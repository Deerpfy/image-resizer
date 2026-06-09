/* Image Resizer - offline, fully client-side image resizing with the Canvas API.
   Classic script: no imports, no exports, no modules. Everything runs in an IIFE
   so nothing leaks to the global scope. No image ever leaves the browser. */
(function () {
  "use strict";

  var MAX_DIM = 10000; // warn before allocating a canvas larger than this on a side

  /* ---- State ----------------------------------------------------------- */
  var sourceImage = null;   // decoded HTMLImageElement used as the draw source
  var sourceURL = null;     // object URL backing the source preview
  var sourceW = 0;
  var sourceH = 0;
  var sourceRatio = 1;
  var sourceName = "image";
  var sourceMime = "";
  var outputBlob = null;    // most recent resized blob
  var outputURL = null;     // object URL backing the result preview
  var outputName = "image.png";
  var oversizeAck = false;  // the user has acknowledged a very large target

  /* ---- Element references --------------------------------------------- */
  var fileInput, dropzone, pickerError;
  var sourceBlock, sourcePreview, sourceDims, sourceType, gifNote;
  var editor, targetReadout;
  var widthInput, heightInput, lockInput, dimError;
  var presetButtons, formatSelect, qualityGroup, qualityInput, qualityValue;
  var resizeBtn, resizeNote, result, outputPreview, outDims, outSize, outName, downloadBtn;

  function byId(id) { return document.getElementById(id); }

  /* ---- Small helpers --------------------------------------------------- */
  function formatSize(bytes) {
    if (bytes < 1024) { return bytes + " B"; }
    var kb = bytes / 1024;
    if (kb < 1024) { return kb.toFixed(1) + " KB"; }
    return (kb / 1024).toFixed(2) + " MB";
  }

  function prettyType(mime) {
    switch (mime) {
      case "image/jpeg": return "JPEG";
      case "image/png": return "PNG";
      case "image/webp": return "WEBP";
      case "image/gif": return "GIF";
      default: return mime || "Unknown";
    }
  }

  function extForMime(mime) {
    switch (mime) {
      case "image/jpeg": return "jpg";
      case "image/png": return "png";
      case "image/webp": return "webp";
      default: return "png";
    }
  }

  // Resolve the mime the canvas should encode. "Keep original" reuses the
  // source format when the canvas can encode it, otherwise falls back to PNG
  // (GIF and other formats cannot be re-encoded by canvas.toBlob).
  function effectiveMime() {
    var value = formatSelect.value;
    if (value === "keep") {
      if (sourceMime === "image/jpeg" || sourceMime === "image/png" || sourceMime === "image/webp") {
        return sourceMime;
      }
      return "image/png";
    }
    return value;
  }

  function baseName(name) {
    var dot = name.lastIndexOf(".");
    var base = dot > 0 ? name.slice(0, dot) : name;
    base = base.replace(/[\\/:*?"<>|]+/g, "_").trim();
    return base || "image";
  }

  function showMessage(el, text) { el.textContent = text; el.hidden = false; }
  function hideMessage(el) { el.textContent = ""; el.hidden = true; }

  function revokeSource() { if (sourceURL) { URL.revokeObjectURL(sourceURL); sourceURL = null; } }
  function revokeOutput() { if (outputURL) { URL.revokeObjectURL(outputURL); outputURL = null; } }

  function updateQualityVisibility() {
    var mime = effectiveMime();
    qualityGroup.hidden = !(mime === "image/jpeg" || mime === "image/webp");
  }

  /* ---- Dimension helpers ----------------------------------------------- */
  function getValidatedDims() {
    var wRaw = widthInput.value.trim();
    var hRaw = heightInput.value.trim();
    if (wRaw === "" || hRaw === "") {
      return { ok: false, msg: "Enter both a width and a height." };
    }
    var w = Number(wRaw);
    var h = Number(hRaw);
    if (!isFinite(w) || !isFinite(h) || !Number.isInteger(w) || !Number.isInteger(h)) {
      return { ok: false, msg: "Width and height must be whole numbers." };
    }
    if (w < 1 || h < 1) {
      return { ok: false, msg: "Width and height must be at least 1 pixel." };
    }
    return { ok: true, w: w, h: h };
  }

  // Live oversized monospace readout of the current target.
  function updateTargetReadout() {
    var d = getValidatedDims();
    targetReadout.textContent = d.ok ? (d.w + " x " + d.h) : "- x -";
  }

  // Round a field to a whole pixel >= 1 when it holds a usable number.
  function clampField(input) {
    var n = Number(input.value);
    if (isFinite(n) && n >= 1) { input.value = String(Math.round(n)); }
  }

  /* ---- Event handlers -------------------------------------------------- */
  function onWidthInput() {
    oversizeAck = false;
    hideMessage(resizeNote);
    if (lockInput.checked && sourceRatio) {
      var w = Number(widthInput.value);
      if (isFinite(w) && w >= 1) {
        heightInput.value = String(Math.max(1, Math.round(w / sourceRatio)));
      }
    }
    updateTargetReadout();
  }

  function onHeightInput() {
    oversizeAck = false;
    hideMessage(resizeNote);
    if (lockInput.checked && sourceRatio) {
      var h = Number(heightInput.value);
      if (isFinite(h) && h >= 1) {
        widthInput.value = String(Math.max(1, Math.round(h * sourceRatio)));
      }
    }
    updateTargetReadout();
  }

  function applyPreset(scale) {
    if (!sourceImage) { return; }
    oversizeAck = false;
    hideMessage(resizeNote);
    hideMessage(dimError);
    widthInput.value = String(Math.max(1, Math.round(sourceW * scale)));
    heightInput.value = String(Math.max(1, Math.round(sourceH * scale)));
    updateTargetReadout();
  }

  function handleFiles(files) {
    hideMessage(pickerError);
    if (!files || !files.length) { return; }

    var file = files[0];
    if (!file.type || file.type.indexOf("image/") !== 0) {
      showMessage(pickerError, "That file is not an image. Choose a PNG, JPEG, WEBP, or GIF.");
      return;
    }

    var url = URL.createObjectURL(file);
    var img = new Image();

    img.onload = function () {
      var w = img.naturalWidth || img.width;
      var h = img.naturalHeight || img.height;
      if (!w || !h) {
        URL.revokeObjectURL(url);
        showMessage(pickerError, "Could not read the image dimensions.");
        return;
      }

      revokeSource(); // release the previous source before keeping the new one
      sourceURL = url;
      sourceImage = img;
      sourceW = w;
      sourceH = h;
      sourceRatio = w / h;
      sourceName = file.name || "image";
      sourceMime = file.type;

      sourcePreview.src = url;
      sourceDims.textContent = w + " x " + h;
      sourceType.textContent = prettyType(file.type);
      widthInput.value = String(w);
      heightInput.value = String(h);
      gifNote.hidden = (file.type !== "image/gif");

      // Clear any previous result.
      revokeOutput();
      outputBlob = null;
      hideResult();
      hideMessage(dimError);
      hideMessage(resizeNote);
      oversizeAck = false;

      // Reveal the source preview and the editor (progressive disclosure).
      sourceBlock.hidden = false;
      editor.hidden = false;
      updateQualityVisibility();
      updateTargetReadout();
    };

    img.onerror = function () {
      URL.revokeObjectURL(url);
      showMessage(pickerError, "That image could not be read. It may be corrupted or an unsupported format.");
    };

    img.src = url;
  }

  function showResult() {
    result.hidden = false;
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(function () { result.classList.add("is-in"); });
    } else {
      result.classList.add("is-in");
    }
  }
  function hideResult() {
    result.hidden = true;
    result.classList.remove("is-in");
  }

  function doResize() {
    if (!sourceImage) { return; }

    var d = getValidatedDims();
    if (!d.ok) { showMessage(dimError, d.msg); return; }
    hideMessage(dimError);

    if ((d.w > MAX_DIM || d.h > MAX_DIM) && !oversizeAck) {
      oversizeAck = true;
      showMessage(resizeNote, "That target is very large (" + d.w + " x " + d.h +
        " px) and may use a lot of memory. Select Resize again to proceed.");
      return;
    }

    var mime = effectiveMime();
    var useQuality = (mime === "image/jpeg" || mime === "image/webp");
    var quality = useQuality ? Number(qualityInput.value) : undefined;

    var canvas;
    try {
      canvas = document.createElement("canvas");
      canvas.width = d.w;
      canvas.height = d.h;
      var ctx = canvas.getContext("2d");
      if (!ctx) { throw new Error("No 2D context."); }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(sourceImage, 0, 0, d.w, d.h);
    } catch (err) {
      showMessage(resizeNote, "Could not allocate a canvas this large. Try smaller dimensions.");
      return;
    }

    showMessage(resizeNote, "Resizing...");

    var onBlob = function (blob) {
      if (!blob) {
        showMessage(resizeNote, "Resizing failed. Try a different format or smaller dimensions.");
        return;
      }
      revokeOutput();
      outputBlob = blob;
      outputURL = URL.createObjectURL(blob);
      outputName = baseName(sourceName) + "-" + d.w + "x" + d.h + "." + extForMime(mime);

      outputPreview.src = outputURL;
      outDims.textContent = d.w + " x " + d.h;
      outSize.textContent = formatSize(blob.size);
      outName.textContent = outputName;

      hideMessage(resizeNote);
      showResult();
    };

    if (useQuality) {
      canvas.toBlob(onBlob, mime, quality);
    } else {
      canvas.toBlob(onBlob, mime);
    }
  }

  function doDownload() {
    if (!outputBlob) { return; }
    // Fresh URL for the download so revoking it cannot break the live preview.
    var url = URL.createObjectURL(outputBlob);
    var a = document.createElement("a");
    a.href = url;
    a.download = outputName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ---- Init ------------------------------------------------------------ */
  function init() {
    fileInput = byId("file-input");
    dropzone = byId("dropzone");
    pickerError = byId("picker-error");
    sourceBlock = byId("source-block");
    sourcePreview = byId("source-preview");
    sourceDims = byId("source-dims");
    sourceType = byId("source-type");
    gifNote = byId("gif-note");
    editor = byId("editor");
    targetReadout = byId("target-readout");
    widthInput = byId("width-input");
    heightInput = byId("height-input");
    lockInput = byId("lock-input");
    dimError = byId("dim-error");
    presetButtons = document.querySelectorAll(".preset");
    formatSelect = byId("format-select");
    qualityGroup = byId("quality-group");
    qualityInput = byId("quality-input");
    qualityValue = byId("quality-value");
    resizeBtn = byId("resize-btn");
    resizeNote = byId("resize-note");
    result = byId("result");
    outputPreview = byId("output-preview");
    outDims = byId("out-dims");
    outSize = byId("out-size");
    outName = byId("out-name");
    downloadBtn = byId("download-btn");

    // File selection.
    fileInput.addEventListener("change", function () {
      handleFiles(fileInput.files);
      fileInput.value = ""; // allow re-selecting the same file
    });

    // Drag and drop onto the picker.
    ["dragenter", "dragover"].forEach(function (ev) {
      dropzone.addEventListener(ev, function (e) { e.preventDefault(); dropzone.classList.add("is-drag"); });
    });
    ["dragleave", "dragend", "drop"].forEach(function (ev) {
      dropzone.addEventListener(ev, function (e) { e.preventDefault(); dropzone.classList.remove("is-drag"); });
    });
    dropzone.addEventListener("drop", function (e) {
      if (e.dataTransfer && e.dataTransfer.files) { handleFiles(e.dataTransfer.files); }
    });

    // Linked dimensions + validation.
    widthInput.addEventListener("input", onWidthInput);
    heightInput.addEventListener("input", onHeightInput);
    widthInput.addEventListener("change", function () { clampField(widthInput); onWidthInput(); });
    heightInput.addEventListener("change", function () { clampField(heightInput); onHeightInput(); });
    lockInput.addEventListener("change", function () {
      if (lockInput.checked) { onWidthInput(); } // re-sync height from width
    });

    // Presets.
    for (var i = 0; i < presetButtons.length; i++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          applyPreset(Number(btn.getAttribute("data-scale")));
        });
      })(presetButtons[i]);
    }

    // Format + quality.
    formatSelect.addEventListener("change", updateQualityVisibility);
    qualityInput.addEventListener("input", function () {
      qualityValue.textContent = Number(qualityInput.value).toFixed(2);
    });
    qualityValue.textContent = Number(qualityInput.value).toFixed(2);

    // Actions.
    resizeBtn.addEventListener("click", doResize);
    downloadBtn.addEventListener("click", doDownload);

    // Release any object URLs if the page is closed mid-session.
    window.addEventListener("pagehide", function () { revokeSource(); revokeOutput(); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
