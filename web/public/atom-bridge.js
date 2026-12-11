// Thin bridge between the Angular UI and the Emscripten module.
//
// This is a classic (non-module) script on purpose: the Emscripten glue exposes
// _slice, FS, stringToNewUTF8, ... as globals, and this file uses them exactly
// the way the original app.js did. Angular only talks to `window.AtomBridge`.
// Callbacks into the UI go through `window.atomUI` (created by SlicerService).

const inputfile = "mesh_tmp";

function atomPtr(value) {
	return window.atomWasm64 ? BigInt(value) : Number(value);
}

// --- Globals invoked by the C++ side (mathutils.h, parallel.cpp, partition.cpp, web.cpp) ---

function setProgress(progress) {
	atomUI.setProgress(progress);
}

function showError(message) {
	atomUI.showError(message);
}

function showWeakError(message) {
	atomUI.showWeakError(message);
}

async function downloadFile(file) {
	const array = FS.readFile(file, { encoding: 'binary' });
	const blob = new Blob([array], { type: 'application/octet-stream' });
	if ("showSaveFilePicker" in window) {
		try {
			const handle = await window.showSaveFilePicker({ suggestedName: file, startIn: "downloads" });
			const writable = await handle.createWritable();
			await writable.write(blob);
			await writable.close();
			return;
		} catch (error) {
			if (error.name === "AbortError" || error instanceof TypeError) return;
		}
	}

	const url = window.URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = file;
	a.style.display = 'none';
	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}

async function writeUpload(file, basename) {
	const array = new Uint8Array(await file.arrayBuffer());
	const extension = file.name.split('.').pop();
	const filename = basename + extension;
	FS.writeFile(filename, array);
	return filename;
}

// --- API used by Angular ---

window.AtomBridge = {
	// Called once from Module.onRuntimeInitialized. Returns the printer profile names.
	init() {
		const stlPath = atomPtr(stringToNewUTF8("ankle.stl"));
		_loadSTL(stlPath);
		_free(stlPath);

		const ptr = _getProfileNames();
		const names = UTF8ToString(Number(ptr)).split("/");
		_free(ptr);
		return names;
	},

	async loadSTL(file) {
		const filename = await writeUpload(file, inputfile);
		const stlPath = atomPtr(stringToNewUTF8(filename));
		_loadSTL(stlPath);
		_free(stlPath);
	},

	// `file` is the user's STL, or null to slice the bundled ankle model.
	slice(p, file) {
		let path = "ankle.stl";
		if (file) {
			path = inputfile + file.name.split('.').pop();
		}
		const stlPath = atomPtr(stringToNewUTF8(path));
		_slice(stlPath, p.nozzleWidth, p.topAngle, p.bottomAngle, p.numberOfCover, p.collisionAngle,
			p.zigzagOffset, p.upCollisionCheck, p.geodesicPerimeters, p.infillType, p.toolOrientation, p.layerFields);
	},

	resume() { _resume(); },

	saveProfile(profile) {
		const oPtr = atomPtr(stringToNewUTF8("toolpath.gcode"));
		const pPtr = atomPtr(stringToNewUTF8(profile));
		_saveProfile(oPtr, pPtr);
	},

	setLayerDirection(layer, degrees) { _setLayerDirection(atomPtr(layer), degrees); },
	getLayerDirection(layer) { return _getLayerDirection(atomPtr(layer)); },
	setLayerFromImage(layer, enabled) { _setLayerFromImage(atomPtr(layer), enabled); },
	getLayerFromImage(layer) { return _getLayerFromImage(atomPtr(layer)); },

	async loadLayerImage(file, layer) {
		const filename = await writeUpload(file, "layer");
		const path = atomPtr(stringToNewUTF8(filename));
		_loadLayerImage(path, atomPtr(layer));
		_free(path);
	},
};
