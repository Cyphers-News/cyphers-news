// ======================= History in motion ========================
//
// Print History GIF and Print History Video: the History Table over the code
// rain exactly as it is on the page (its style, colour, density and speed),
// because the rain is read straight off its own canvas (#canv, coderain.js)
// frame by frame. The table is captured once with html2canvas, on transparent
// pixels, and laid over each frame: the page's background, the part of the
// rain that sits behind the table on screen, then the table.
//
// The GIF drives the rain itself while it records, one frame of rain per GIF
// frame, so it plays at the rain's own speed; its last frames fade into its
// first, so it loops without a jump. It is written by a small encoder below
// (one 255-colour palette, and every frame after the first carries only the
// pixels that changed). The video is the browser's MediaRecorder reading a
// canvas: MP4 where the browser writes it, WebM where it does not. Nothing
// leaves the device.

var MOTION_GIF_MS = 2400 // one GIF loop
var MOTION_GIF_FADE = 12 // frames at the end that fade into the start
var MOTION_VIDEO_MS = 6000
var MOTION_VIDEO_FPS = 30
var MOTION_PAD = 34 // page pixels of rain around the table on every side

var motionBusy = false

// ---- the layers ------------------------------------------------------

// The rain canvas, when the rain is on and drawn.
function motionRainCanvas() {
	if (typeof optMatrixCodeRain === "undefined" || !optMatrixCodeRain) return null
	var c = document.getElementById("canv")
	if (c === null || c.style.display === "none" || !c.width || !c.height) return null
	return c
}

// The History Table at the scale `scaleFor` picks, on transparent pixels,
// sized as Print History Table sizes it (its row × buttons hidden), and the
// frame around it: the table and a border of rain, where it sits on screen.
function motionCaptureTable(scaleFor) {
	return ensureHtml2Canvas().then(function () {
		var el = document.querySelector(".HistoryTable")
		var tw = $(el).outerWidth() + 10, th = $(el).outerHeight() + 10
		var width = tw + MOTION_PAD * 2, height = th + MOTION_PAD * 2
		var scale = scaleFor(width, height)
		var rect = el.getBoundingClientRect()
		return html2canvas(el, {
			allowTaint: false,
			backgroundColor: "rgba(0,0,0,0)",
			logging: false,
			width: tw,
			height: th,
			scale: scale,
			onclone: function (doc) {
				var dels = doc.querySelectorAll(".histDelX")
				for (var i = 0; i < dels.length; i++) dels[i].style.visibility = "hidden"
				return shareCloneFonts(doc)
			}
		}).then(function (canvas) {
			return {
				table: canvas,
				W: Math.round(width * scale), H: Math.round(height * scale),
				width: width, height: height, scale: scale,
				left: rect.left - MOTION_PAD, top: rect.top - MOTION_PAD,
				bg: window.getComputedStyle(document.body).getPropertyValue("background-color") || "#000"
			}
		})
	})
}

// One frame: the page's background, the rain from behind the table and its
// border (repeated down the frame when that is taller than the window), then
// the table.
function motionCompose(ctx, set, rain) {
	var W = set.W, H = set.H, s = set.scale
	ctx.setTransform(1, 0, 0, 1, 0, 0)
	ctx.globalAlpha = 1
	ctx.fillStyle = set.bg
	ctx.fillRect(0, 0, W, H)
	var k = rain.width / Math.max(1, rain.clientWidth || window.innerWidth) // rain pixels per page pixel
	var sw = Math.min(rain.width, set.width * k), sh = Math.min(rain.height, set.height * k)
	var sx = Math.max(0, Math.min(rain.width - sw, set.left * k))
	var sy = Math.max(0, Math.min(rain.height - sh, set.top * k))
	var dw = sw / k * s, dh = sh / k * s
	ctx.globalAlpha = set.rainAlpha
	for (var ty = 0; ty < H; ty += dh) {
		for (var tx = 0; tx < W; tx += dw) ctx.drawImage(rain, sx, sy, sw, sh, tx, ty, dw, dh)
	}
	ctx.globalAlpha = 1
	ctx.drawImage(set.table, Math.round(MOTION_PAD * s), Math.round(MOTION_PAD * s))
}

function motionPrepare(scaleFor) {
	if (typeof sHistory === "undefined" || !sHistory.length || document.querySelector(".HistoryTable") === null) {
		return Promise.reject(Object.assign(new Error("empty history"), { code: "NO_HISTORY" }))
	}
	var rain = motionRainCanvas()
	if (rain === null) return Promise.reject(Object.assign(new Error("rain off"), { code: "NO_RAIN" }))
	return motionCaptureTable(scaleFor).then(function (set) {
		var op = Number(window.getComputedStyle(rain).opacity)
		set.rainAlpha = Number.isFinite(op) ? op : 1
		return { set: set, rain: rain }
	})
}

function motionFileName(ext) { // phrase-with-spaces_2026-12-14_10-23-52_table.gif, as Print History Table names its png
	return sHistory[0].normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ /g, "-").replace(/["|']/g, "")
		+ "_" + getTimestamp() + "_table." + ext
}

// ---- GIF -------------------------------------------------------------

var motionLzwStamp = null
var motionLzwCodes = null
var motionLzwGen = 0

// GIF LZW, 8-bit minimum code size, codes growing to 12 bits, a clear code
// when the table is full. Writes into `out` and returns the byte count.
function motionLzw(idx, out) {
	if (motionLzwStamp === null) {
		motionLzwStamp = new Int32Array(4096 * 256)
		motionLzwCodes = new Uint16Array(4096 * 256)
	}
	var stamp = motionLzwStamp, codes = motionLzwCodes
	var gen = ++motionLzwGen
	var n = idx.length
	var codeSize = 9, next = 258, acc = 0, nbits = 0, o = 0

	acc |= 256 << nbits; nbits += codeSize
	while (nbits >= 8) { out[o++] = acc & 255; acc >>>= 8; nbits -= 8 }
	var prefix = idx[0]
	for (var i = 1; i < n; i++) {
		var k = idx[i]
		var key = (prefix << 8) | k
		if (stamp[key] === gen) { prefix = codes[key]; continue }
		acc |= prefix << nbits; nbits += codeSize
		while (nbits >= 8) { out[o++] = acc & 255; acc >>>= 8; nbits -= 8 }
		if (next >= (1 << codeSize) && codeSize < 12) codeSize++
		if (next >= 4095) {
			acc |= 256 << nbits; nbits += codeSize
			while (nbits >= 8) { out[o++] = acc & 255; acc >>>= 8; nbits -= 8 }
			codeSize = 9; next = 258; gen = ++motionLzwGen
		} else {
			stamp[key] = gen; codes[key] = next++
		}
		prefix = k
	}
	acc |= prefix << nbits; nbits += codeSize
	while (nbits >= 8) { out[o++] = acc & 255; acc >>>= 8; nbits -= 8 }
	if (next >= (1 << codeSize) && codeSize < 12) codeSize++
	acc |= 257 << nbits; nbits += codeSize
	while (nbits >= 8) { out[o++] = acc & 255; acc >>>= 8; nbits -= 8 }
	if (nbits > 0) out[o++] = acc & 255
	return o
}

// Up to 255 colours by median cut over a 15-bit histogram; index 255 is kept
// for "unchanged since the last frame".
function motionPalette(hist) {
	var keys = []
	for (var k = 0; k < 32768; k++) if (hist[k] > 0) keys.push(k)
	var ch = function (key, c) { return c === 0 ? key >> 10 : c === 1 ? (key >> 5) & 31 : key & 31 }
	var boxOf = function (list) {
		var lo = [31, 31, 31], hi = [0, 0, 0], count = 0
		for (var i = 0; i < list.length; i++) {
			for (var c = 0; c < 3; c++) {
				var v = ch(list[i], c)
				if (v < lo[c]) lo[c] = v
				if (v > hi[c]) hi[c] = v
			}
			count += hist[list[i]]
		}
		var axis = 0, range = -1
		for (var a = 0; a < 3; a++) if (hi[a] - lo[a] > range) { range = hi[a] - lo[a]; axis = a }
		return { keys: list, count: count, axis: axis, range: range }
	}
	var boxes = [boxOf(keys)]
	while (boxes.length < 255) {
		var best = -1, score = 0
		for (var b = 0; b < boxes.length; b++) {
			if (boxes[b].keys.length < 2 || boxes[b].range < 1) continue
			var sc = Math.sqrt(boxes[b].count) * boxes[b].range
			if (sc > score) { score = sc; best = b }
		}
		if (best < 0) break
		var box = boxes[best]
		var axis = box.axis
		box.keys.sort(function (x, y) { return ch(x, axis) - ch(y, axis) })
		var half = box.count / 2, run = 0, cut = 1
		for (var j = 0; j < box.keys.length - 1; j++) {
			run += hist[box.keys[j]]
			cut = j + 1
			if (run >= half) break
		}
		boxes.splice(best, 1, boxOf(box.keys.slice(0, cut)), boxOf(box.keys.slice(cut)))
	}
	var colors = new Uint8Array(256 * 3)
	for (var p = 0; p < boxes.length; p++) {
		var r = 0, g = 0, bl = 0, n = 0
		for (var q = 0; q < boxes[p].keys.length; q++) {
			var key2 = boxes[p].keys[q], w = hist[key2]
			r += ((key2 >> 10) * 8 + 4) * w
			g += (((key2 >> 5) & 31) * 8 + 4) * w
			bl += ((key2 & 31) * 8 + 4) * w
			n += w
		}
		colors[p * 3] = Math.round(r / n)
		colors[p * 3 + 1] = Math.round(g / n)
		colors[p * 3 + 2] = Math.round(bl / n)
	}
	return { colors: colors, size: boxes.length, lut: new Int16Array(32768).fill(-1) }
}

function motionNearest(pal, key) {
	var hit = pal.lut[key]
	if (hit >= 0) return hit
	var r = (key >> 10) * 8 + 4, g = ((key >> 5) & 31) * 8 + 4, b = (key & 31) * 8 + 4
	var best = 0, dist = 1e9
	for (var i = 0; i < pal.size; i++) {
		var dr = pal.colors[i * 3] - r, dg = pal.colors[i * 3 + 1] - g, db = pal.colors[i * 3 + 2] - b
		var d = dr * dr * 3 + dg * dg * 4 + db * db * 2
		if (d < dist) { dist = d; best = i }
	}
	pal.lut[key] = best
	return best
}

function motionQuantize(pal, px) {
	var idx = new Uint8Array(px.length / 4)
	for (var i = 0, j = 0; j < idx.length; i += 4, j++) {
		idx[j] = motionNearest(pal, ((px[i] >> 3) << 10) | ((px[i + 1] >> 3) << 5) | (px[i + 2] >> 3))
	}
	return idx
}

function motionYield() {
	return new Promise(function (resolve) { setTimeout(resolve, 0) })
}

// Record the frames: the page's rain timer is paused and the rain is stepped
// here instead, one step per frame, at its own pace, so the GIF holds every
// frame the page would have shown. The rain's own timer comes back after.
function motionRecordGif(set, rain) {
	var W = set.W, H = set.H
	var canvas = document.createElement("canvas")
	canvas.width = W
	canvas.height = H
	var ctx = canvas.getContext("2d", { willReadFrequently: true })
	var interval = coderainFrameInterval()
	var frames = Math.max(12, Math.round(MOTION_GIF_MS / interval))
	var fade = Math.min(MOTION_GIF_FADE, Math.floor(frames / 4))
	var head = [], out = new Array(frames), pal = null
	clearInterval(code_rain)
	var restore = function () {
		clearInterval(code_rain)
		if (optMatrixCodeRain) code_rain = setInterval(matrix, coderainFrameInterval())
	}
	return new Promise(function (resolve, reject) {
		var i = 0, start = performance.now()
		var tick = function () {
			try {
				matrix()
				motionCompose(ctx, set, rain)
				var img = ctx.getImageData(0, 0, W, H)
				if (i === 0) {
					var hist = new Uint32Array(32768), px = img.data
					for (var p = 0; p < px.length; p += 4) hist[((px[p] >> 3) << 10) | ((px[p + 1] >> 3) << 5) | (px[p + 2] >> 3)]++
					pal = motionPalette(hist)
				}
				if (i < fade) head.push(img.data) // shown later, mixed with the last frames
				else if (i < frames) out[i] = motionQuantize(pal, img.data)
				else { // the last frames fade into the first: loop frame k is mostly this one, a little of the k-th
					var k = i - frames, first = head[k], cur = img.data, w = (k + 1) / (fade + 1)
					for (var q = 0; q < cur.length; q += 4) {
						cur[q] = cur[q] * (1 - w) + first[q] * w
						cur[q + 1] = cur[q + 1] * (1 - w) + first[q + 1] * w
						cur[q + 2] = cur[q + 2] * (1 - w) + first[q + 2] * w
					}
					out[k] = motionQuantize(pal, cur)
					head[k] = null
				}
				i++
				if (i % 10 === 0) displayCalcNotification("Recording the GIF… " + Math.round(i / (frames + fade) * 100) + "%", 4000)
				if (i < frames + fade) setTimeout(tick, Math.max(0, start + i * interval - performance.now()))
				else { restore(); resolve({ frames: out, pal: pal, W: W, H: H, delay: Math.max(2, Math.round(interval / 10)) }) }
			} catch (err) { restore(); reject(err) }
		}
		tick()
	})
}

function motionEncodeGif(rec) {
	var W = rec.W, H = rec.H, pal = rec.pal
	var put16 = function (arr, at, v) { arr[at] = v & 255; arr[at + 1] = (v >> 8) & 255 }
	var parts = []
	var head = new Uint8Array(13 + 768 + 19)
	var h = 0
	"GIF89a".split("").forEach(function (c) { head[h++] = c.charCodeAt(0) })
	put16(head, h, W); h += 2
	put16(head, h, H); h += 2
	head[h++] = 0xF7 // a 256-entry global colour table
	head[h++] = 0
	head[h++] = 0
	head.set(pal.colors, h); h += 768
	head.set([0x21, 0xFF, 0x0B], h); h += 3 // loop forever
	"NETSCAPE2.0".split("").forEach(function (c) { head[h++] = c.charCodeAt(0) })
	head.set([0x03, 0x01, 0x00, 0x00, 0x00], h); h += 5
	parts.push(head)

	var prev = null
	var idx = new Uint8Array(W * H)
	var lzw = new Uint8Array(W * H * 2 + 1024)
	var f = 0
	var step = function () {
		var cur = rec.frames[f]
		for (var j = 0; j < idx.length; j++) idx[j] = (prev !== null && cur[j] === prev[j]) ? 255 : cur[j]
		prev = cur
		if (f > 0) rec.frames[f - 1] = null
		var len = motionLzw(idx, lzw)
		var frame = new Uint8Array(8 + 10 + 1 + len + Math.ceil(len / 255) + 1)
		var o = 0
		frame.set([0x21, 0xF9, 0x04, f > 0 ? 0x05 : 0x04], o); o += 4 // keep the last frame under this one; index 255 is see-through
		put16(frame, o, rec.delay); o += 2
		frame[o++] = 255
		frame[o++] = 0
		frame[o++] = 0x2C
		put16(frame, o, 0); o += 2
		put16(frame, o, 0); o += 2
		put16(frame, o, W); o += 2
		put16(frame, o, H); o += 2
		frame[o++] = 0
		frame[o++] = 8
		for (var at = 0; at < len; at += 255) {
			var size = Math.min(255, len - at)
			frame[o++] = size
			frame.set(lzw.subarray(at, at + size), o); o += size
		}
		frame[o++] = 0
		parts.push(frame)
		f++
		if (f % 10 === 0) displayCalcNotification("Writing the GIF… " + Math.round(f / rec.frames.length * 100) + "%", 4000)
		if (f < rec.frames.length) return motionYield().then(step)
		parts.push(new Uint8Array([0x3B]))
		return new Blob(parts, { type: "image/gif" })
	}
	return step()
}

// ---- video -----------------------------------------------------------

function motionVideoType() {
	if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return null
	var types = ["video/mp4;codecs=avc1.42E01F", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]
	for (var i = 0; i < types.length; i++) if (MediaRecorder.isTypeSupported(types[i])) return types[i]
	return null
}

// The rain keeps its own timer here; each screen frame copies what it shows.
function motionRecordVideo(set, rain, type) {
	var canvas = document.createElement("canvas")
	canvas.width = set.W - (set.W % 2) // the video encoders want even sides
	canvas.height = set.H - (set.H % 2)
	var ctx = canvas.getContext("2d")
	motionCompose(ctx, set, rain)
	var stream = canvas.captureStream(MOTION_VIDEO_FPS)
	var recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8000000 })
	var chunks = []
	recorder.ondataavailable = function (e) { if (e.data && e.data.size > 0) chunks.push(e.data) }
	return new Promise(function (resolve, reject) {
		recorder.onerror = function (e) { reject(e.error || new Error("recording failed")) }
		recorder.onstop = function () {
			stream.getTracks().forEach(function (t) { t.stop() })
			if (chunks.length === 0) reject(new Error("empty video"))
			else resolve(new Blob(chunks, { type: type.split(";")[0] }))
		}
		var start = null
		var tick = function (now) {
			if (start === null) start = now
			if (now - start >= MOTION_VIDEO_MS) { recorder.stop(); return }
			motionCompose(ctx, set, rain)
			requestAnimationFrame(tick)
		}
		recorder.start(250)
		requestAnimationFrame(tick)
	})
}

// ---- preview ---------------------------------------------------------

// The share card's preview dialog, showing the GIF or the video, with Share
// where the device can take the file, and Save.
function showMotionPreview(result) {
	if (typeof closePrintImagePreview === "function") closePrintImagePreview()
	closeShareCardPreview(false)
	sharePreviewRestoreFocus = document.activeElement
	result.url = URL.createObjectURL(result.blob)
	sharePreviewState = result // so closeShareCardPreview lets the file go

	var overlay = document.createElement("div")
	overlay.className = "sharePreviewOverlay"
	overlay.addEventListener("click", function (event) {
		if (event.target === overlay) closeShareCardPreview(true)
	})
	var dialog = document.createElement("section")
	dialog.className = "sharePreviewDialog"
	dialog.setAttribute("role", "dialog")
	dialog.setAttribute("aria-modal", "true")
	dialog.setAttribute("aria-label", result.video ? "History table video" : "History table GIF")
	var close = document.createElement("button")
	close.type = "button"
	close.className = "sharePreviewClose"
	close.setAttribute("aria-label", "Close preview")
	close.textContent = "×"
	close.addEventListener("click", function () { closeShareCardPreview(true) })
	var actions = document.createElement("div")
	actions.className = "sharePreviewActions"
	var file = new File([result.blob], result.fileName, { type: result.blob.type })
	var canShare = false
	try { canShare = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) } catch (err) { canShare = false }
	if (canShare) actions.appendChild(sharePreviewButton("Share", function () {
		Promise.resolve(navigator.share({ files: [file] })).catch(function (err) {
			if (err && err.name === "AbortError") return
			displayCalcNotification("It could not be shared — Save is still available", 3000)
		})
	}))
	actions.appendChild(sharePreviewButton(result.video ? "Save video" : "Save gif", function () { download(result.fileName, result.url) }))
	var area = document.createElement("div")
	area.className = "sharePreviewImageArea"
	var media
	if (result.video) {
		media = document.createElement("video")
		media.autoplay = true
		media.loop = true
		media.muted = true
		media.playsInline = true
	} else {
		media = document.createElement("img")
		media.alt = "History table"
	}
	media.className = "sharePreviewImage"
	media.src = result.url
	area.appendChild(media)
	dialog.appendChild(close)
	dialog.appendChild(actions)
	dialog.appendChild(area)
	overlay.appendChild(dialog)
	document.body.appendChild(overlay)
	document.body.classList.add("noScroll")
	close.focus()
}

// ---- the two buttons -------------------------------------------------

function motionFailed(err, what) {
	var code = err && err.code
	displayCalcNotification(code === "NO_HISTORY" ? "The history table is empty"
		: code === "NO_RAIN" ? "Turn the code rain on first, it is what moves"
		: "The " + what + " could not be made", 2800)
}

function printHistoryGif() {
	if (motionBusy) return
	motionBusy = true
	motionPrepare(function (w, h) { return Math.min(1, 640 / w, 900 / h) }).then(function (p) {
		displayCalcNotification("Recording the GIF…", 4000)
		return motionRecordGif(p.set, p.rain)
	}).then(motionEncodeGif).then(function (blob) {
		displayCalcNotification("GIF ready", 1200)
		showMotionPreview({ blob: blob, video: false, fileName: motionFileName("gif") })
	}).catch(function (err) { motionFailed(err, "GIF") }).finally(function () { motionBusy = false })
}

function printHistoryVideo() {
	if (motionBusy) return
	var type = motionVideoType()
	if (type === null || typeof HTMLCanvasElement.prototype.captureStream !== "function") {
		displayCalcNotification("This browser cannot record video — Print History GIF still works", 3200)
		return
	}
	motionBusy = true
	motionPrepare(function (w, h) { return Math.min(2, 1080 / w, 1920 / h) }).then(function (p) {
		displayCalcNotification("Recording a " + (MOTION_VIDEO_MS / 1000) + " second video…", MOTION_VIDEO_MS + 1500)
		return motionRecordVideo(p.set, p.rain, type)
	}).then(function (blob) {
		displayCalcNotification("Video ready", 1200)
		showMotionPreview({ blob: blob, video: true, fileName: motionFileName(blob.type === "video/mp4" ? "mp4" : "webm") })
	}).catch(function (err) { motionFailed(err, "video") }).finally(function () { motionBusy = false })
}

$(document).ready(function () {
	$("body").on("click", "#btn-print-history-gif", printHistoryGif)
	$("body").on("click", "#btn-print-history-video", printHistoryVideo)
})
