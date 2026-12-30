let markerNum = 1;
let shiftKeyHeld = false;
let ctrlKeyHeld = false;
let savedRecently = false;

document.addEventListener('visibilitychange', function (){
	if (document.visibilityState === "hidden"){
		shiftKeyHeld = false;
		ctrlKeyHeld = false;
	}
})
document.addEventListener('keyup', e => {
	switch (e.key){
		case "Shift":
			shiftKeyHeld = false;
			break;
		case "Control":
			ctrlKeyHeld = false;
			break;
	}
})
document.addEventListener('keydown', e => {
	if (e.key === "Shift")
		shiftKeyHeld = true;
	else if (e.key == "Control")
		ctrlKeyHeld = true;
	else{
		const start = Editor.selectionStart;
		const value = Editor.value;
		if (e.key === "Tab") {
			e.preventDefault();
			Editor.value = value.substring(0, start) + '\t' + value.substring(start);
			Editor.selectionStart = start + 1;
		}
		if ((e.key === "s" || e.key === "S") && ctrlKeyHeld) {
			e.preventDefault();
			SAVEtheworld();
		}
		if ((e.key === "o" || e.key === "O") && ctrlKeyHeld) {
			e.preventDefault();
			LOADthescript();
		}
		if (e.key === "Enter" && shiftKeyHeld) {
			e.preventDefault();
			const stnlen = `\n#MARKER ${markerNum}\n`;
			Editor.value = value.substring(0, start) + stnlen + value.substring(start);
			Editor.selectionStart = start + stnlen.length;
			Editor.selectionEnd = start + stnlen.length;
			markerNum ++;
		}
	}
})

//perhaps use Document.caretPositionFromPoint() for suggestion boxes, etc

Editor.value += "#MARKER 0\n"; 

function SAVEtheworld() {
	if (!shiftKeyHeld){
		const content = Editor.value;
		if (!content.trim()) {
			alert("Nothing in editor");
			return;
		}
		
		if (!confirm("Save code as a file?"))
			return;
		
		const blob = new Blob([content], { type: 'text/plain' });
		
		const zelda = document.createElement('a');
		zelda.href = URL.createObjectURL(blob);
		zelda.download = 'mycode.phasm';

		zelda.click();

		URL.revokeObjectURL(zelda.href);
		zelda.remove();
	}else if(confirm("Save to local storage? If you have anything there, this will overwrite it.")){
		try{
			localStorage.setItem("tempsavefile",btoa(Editor.value.trim()))
			alert("File saved to your browser's local storage.")
		}catch (err){
			alert(`There was an error in saving to your browser's local storage. Message: ${err}`)
		}
	}
	savedRecently = true;
	setTimeout(function() {savedRecently=false;},60000)
}

async function LOADthescript(){
	if (Editor.value.trim().length > 10)
		if (!confirm("Looks like you've written some stuff. Are you sure you want to load a file" + ((shiftKeyHeld)?" from local storage?":"?")))
			return;
	if (!shiftKeyHeld){
		try{
			const [handle] = await window.showOpenFilePicker({
				multiple: false,
				types: [
					{
						description: "PHASM files",
						accept: {"text/plain": [".phasm"]}
					}
				]
			});
			const file = await handle.getFile();
			Editor.value = await file.text();
		}catch (err){
			if (err.name === "AbortError")
				return;
			console.error(err)
		}
	}else{
		Editor.value = atob(localStorage.getItem("tempsavefile"))
	}
	savedRecently = true;
	setTimeout(function() {savedRecently=false;},60000)
}

function tipsandtricks(){
	document.getElementById("tutorialbox").style = "z-index: 2;";
}
function tipsandtricksgoaway(){
	document.getElementById("tutorialbox").style = "display: none;";
}
window.addEventListener("beforeunload",(event) => {
	if (!savedRecently && Editor.value.length > 10){
		event.preventDefault();
		event.returnValue = "";
	}
})