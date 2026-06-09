# Image Resizer

A tiny, fully offline tool that resizes a single image entirely in your browser using the Canvas API. Pick an image, set a target width and height (optionally locked to the original aspect ratio), choose an output format, resize, and download the result. Nothing is uploaded: there is no server and no network request at any point. All decoding, resizing, and encoding happen locally on your device.

## How to run

Open `index.html` by double-clicking it, or drag it into any modern browser. It runs directly from disk on the `file://` protocol. No web server, no build step, and no internet connection are required.

## How to use

1. Choose an image with the file picker, or drag a file onto the drop area. Supported inputs: PNG, JPEG, WEBP, and GIF (first frame only).
2. The original dimensions are shown and the width and height fields are prefilled.
3. Edit the width or height. With "Lock aspect ratio" on (the default), changing one updates the other to keep the proportions.
4. Optionally use the 25, 50, 75, or 100 percent presets to set both dimensions from the source size.
5. Choose an output format. "Keep original" reuses the source format where possible. A quality slider (0.1 to 1.0) appears only for JPEG and WEBP; PNG ignores quality.
6. Select "Resize image". The resized preview and the output file size are shown.
7. Select "Download" to save the file. It is named `originalName-WidthxHeight.ext`.

## Supported formats

- Input: PNG, JPEG, WEBP, GIF (first frame).
- Output: PNG, JPEG, WEBP, or "Keep original". When the source is a GIF or another format the Canvas API cannot encode, "Keep original" produces a PNG.

## Notes

- Animated images (GIF and similar): only the first frame is read and resized. This is a Canvas limitation and is stated in the interface.
- Very large targets: if either side exceeds 10000 pixels, the tool warns before allocating the canvas, because large canvases can use a lot of memory or fail in the browser. Select Resize again to proceed.
- Privacy and memory: images never leave your device. The temporary in-memory object URLs created for previews and downloads are released as soon as they are no longer needed.
- Fonts: the interface uses your system fonts so it works with no network access. No fonts, scripts, styles, or images are fetched from the internet.

## File layout

    image-resizer/
        index.html
        assets/css/style.css
        assets/js/tool.js
        README.md
