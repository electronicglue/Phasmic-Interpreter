const ctx = canvas2d.getContext("2d");
const CELL_SIZE = ((canvas2d.width + canvas2d.height)/2)/64

const runButton = document.getElementById("run")
const pauseButton = document.getElementById("pause")
const stepButton = document.getElementById("stepinstr")

let LOCK = false;
let prepareThyselfToExit = false;
let doneExiting = false;

//todo: have an #include instruction that loads commands from the server when requested

var programCounter = 0;
var pause = false;
var RAM = {"neg":-1, "pi":3.1415926535897932};
var marker2Position = {};
var shellEmulatorText = [];
let pcdirty = false;
let stepInstruction = false;
var recentInputs = []; // should be a len ~16 list with the recent user inputs that the application can consume 

function throwError(errmsg){ 
	alert(`Error parsing line ${programCounter} - Message: ${errmsg}`);//uhh... maybe replace alerts with something better
}
// defs
function setPixel(x,y,color){
	try{
	ctx.fillStyle = `rgb(${color&(255<<16)},${color&(255<<8)},${color&255})`;
	const px = x*CELL_SIZE;
	const py = y*CELL_SIZE;
	ctx.fillRect(px,py,CELL_SIZE,CELL_SIZE)
	} catch (err){
		throwError(err)
	}
}
function setPixelRGB(x,y,colr,colg,colb){
	let regularexpression = /\d+/;
	if (regularexpression.test(colr) && regularexpression.test(colg) && regularexpression.test(colb)){
		ctx.fillStyle = `rgb(${colr},${colg},${colb})`;
		const px = x*CELL_SIZE;
		const py = y*CELL_SIZE;
		ctx.fillRect(px,py,CELL_SIZE,CELL_SIZE)
	}else
		throw new Error(`Invalid RGB colors!! What was given: ${colr},${colg},${colb} - should have been whole digits instead`)
}
function setPixelRectRGB(x,y,w,h,colr,colg,colb){
	let regularexpression = /\d+/;
	if (regularexpression.test(colr) && regularexpression.test(colg) && regularexpression.test(colb)){
		ctx.fillStyle = `rgb(${colr},${colg},${colb})`;
		const px = x*CELL_SIZE;
		const py = y*CELL_SIZE;
		ctx.fillRect(px,py,w*CELL_SIZE,h*CELL_SIZE)
	}else
		throw new Error(`Invalid RGB colors!! What was given: ${colr},${colg},${colb} - should have been whole digits instead`)
}
function memget(ind){
	return RAM[ind.toString()]
}
function memset(id,val){
	try{
		RAM[id.toString()] = val;
	}catch(err){
		throwError(`Had trouble running memset -> ${err}`);
	}
}
function memfree(ind,val){
	try{
		delete RAM[ind.toString()];
	}catch(err){
		throw new Error(`Had trouble running memfree -> ${err}`);
	}
}

class EvaluatableExpression {
	constructor(expression) {
		this.expr = String(expression);
	}
	append(val){
		this.expr += val.toString();
	}
	evaluateString(){
		let splt = this.expr.split(/(?<!\\)(?:\\\\)*\+/,2)
		if (splt.length > 1){
			const ind = this.expr.search(/(?<!\\)(?:\\\\)*\+/)
			if (splt[0].length > 0 && splt[1].length > 0)
				return new EvaluatableExpression(parameterString(this.expr.substring(0,ind),true)).evaluateString() + new EvaluatableExpression(parameterString(this.expr.substring(ind+1),true)).evaluateString()
			throw new Error(`Error evaluating expression: ${this.expr}`)
			return this.expr;
		}
		return this.expr;
	}
	evaluate() { //TODO: bitwise operations
		if (this.expr.length < 1){
			throw new Error(`Missing context in operation: ${this.expr}`)
			return 0;
		}
		//P
		let splt = this.expr.split(/>>|<<|[\^\|&]/,2) // Bitwise
		if (splt.length>1){
			const op = this.expr.match(/>>|<<|[\^\|&]/)[0]
			const photonist = this.expr.search(/>>|<<|[\^\|&]/)
			if (splt[0].length > 0 && splt[1].length > 0){
				let fsf = 0;
				switch (op){
					case "<<":
						fsf = new EvaluatableExpression(this.expr.substring(0,photonist)).evaluate() << new EvaluatableExpression(this.expr.substring(photonist+2)).evaluate();
						break;
					case ">>":
						fsf = new EvaluatableExpression(this.expr.substring(0,photonist)).evaluate() >> new EvaluatableExpression(this.expr.substring(photonist+2)).evaluate();
						break;
					case "|":
						fsf = new EvaluatableExpression(this.expr.substring(0,photonist)).evaluate() | new EvaluatableExpression(this.expr.substring(photonist+1)).evaluate();
						break;
					case "^":
						fsf = new EvaluatableExpression(this.expr.substring(0,photonist)).evaluate() ^ new EvaluatableExpression(this.expr.substring(photonist+1)).evaluate();
						break;
					case "&":
						fsf = new EvaluatableExpression(this.expr.substring(0,photonist)).evaluate() & new EvaluatableExpression(this.expr.substring(photonist+1)).evaluate();
						break;
					case "~":
						fsf = ~(new EvaluatableExpression(this.expr.substring(photonist+1)).evaluate());
						break;
				}
				if (Number.isNaN(fsf))
					return 0;
				return fsf;
			}
			throw new Error(`Error evaluating bitwise expression: ${this.expr}`)
			return 0;
		}else{
			splt = this.expr.split(/(\*\*)/,2) // E
			if (splt.length>1){
				const ind = this.expr.search(/(\*\*)/)
				if (splt[0].length > 0 && splt[1].length > 0)
					return new EvaluatableExpression(this.expr.substring(0,ind)).evaluate() ** new EvaluatableExpression(this.expr.substring(ind+2)).evaluate()
				throw new Error(`Error evaluating expression: ${this.expr}`)
				return 0;
			}else{
				splt = this.expr.split(/[\*\/%]/,2) // M,D
				if (splt.length>1){
					const op = this.expr.match(/[\*\/%]/)[0]
					const photonist = this.expr.search(/[\*\/%]/)
					if (splt[0].length > 0 && splt[1].length > 0)
						if (op === "*")
							return new EvaluatableExpression(this.expr.substring(0,photonist)).evaluate() * new EvaluatableExpression(this.expr.substring(photonist+1)).evaluate()
						else if (op === "%"){
							const fsf = new EvaluatableExpression(this.expr.substring(0,photonist)).evaluate() % new EvaluatableExpression(this.expr.substring(photonist+1)).evaluate();
							if (Number.isNaN(fsf))
								return 9e+307
							return fsf;
						}else{
							const fsf = new EvaluatableExpression(this.expr.substring(0,photonist)).evaluate() / new EvaluatableExpression(this.expr.substring(photonist+1)).evaluate();
							if (Number.isNaN(fsf))
								return 9e+307
							return fsf;
						}
					throw new Error(`Error evaluating expression: ${this.expr}`)
					return 0;
				}else{
					splt = this.expr.split(/[\+\-]/,2) // A,S
					if (splt.length > 1){
						const op = this.expr.match(/[\+\-]/)[0]
						const ind = this.expr.search(/[\+\-]/)
						if (splt[0].length > 0 && splt[1].length > 0) //todo: if sign is - and there's nothing to the left, make the expression negative
							if (op === "+")
								return new EvaluatableExpression(this.expr.substring(0,ind)).evaluate() + new EvaluatableExpression(this.expr.substring(ind+1)).evaluate()
							else
								return new EvaluatableExpression(this.expr.substring(0,ind)).evaluate() - new EvaluatableExpression(this.expr.substring(ind+1)).evaluate()
						throw new Error(`Error evaluating expression: ${this.expr}`)
						return 0;
					}else{
						if (RAM[this.expr] !== undefined)
							return RAM[this.expr]
						if (Number.isNaN(Number(this.expr))){
							throw new Error(`Unrecognized symbol ${this.expr}`)
							return 0;
						}
						return Number(this.expr)
					}
				}
			}
		}
	}
	
	toString() {
		return this.evaluateString();
	}
}

function GOTO(line){
	if (String(line).charAt(0) == "\""){
		const spmst = new EvaluatableExpression(line).evaluateString().substring(1);
		const m2p = marker2Position[spmst]
		if (m2p === undefined)
			throw new Error(`Undefined marker point ${line} -> ${spmst}`)
		programCounter = m2p+0;
		pcdirty = true;
	}
	else{
		const m2p = marker2Position[String(new EvaluatableExpression(line).evaluate())]
		if (m2p === undefined)
			throw new Error(`Undefined marker point ${line}`)
		programCounter = m2p+0;
		pcdirty = true;
	}
}
function TEST(comp1,operation,comp2,jumpto){
	let res1 = new EvaluatableExpression(comp1).evaluate()
	let res2 = new EvaluatableExpression(comp2).evaluate()
	switch (operation){
		case "<":
			if (res1 < res2)
				GOTO(jumpto);
			break;
		case "<=":
			if (res1 < res2)
				GOTO(jumpto);
			break;
		case ">":
			if (res1 > res2)
				GOTO(jumpto);
			break;
		case ">=":
			if (res1 >= res2)
				GOTO(jumpto);
			break;
		case "==":
			if (res1 == res2)
				GOTO(jumpto);
			break;
		case "=":
			if (res1 == res2)
				GOTO(jumpto);
			break;
		default:
			throw new Error(`Comparison operation ${operation} is undefined!`)
			break;
	}
}

function getLines(txt, maxWidth) {
	const words = txt.split('');
	const lines = [];
	let currentLine = words[0];

	for (let i = 1; i < words.length; i++) { //not my code :(
		const word = words[i];
		const width = ctx.measureText(currentLine + '' + word).width; // why is measureText in Context2D :sob:
		if (width < maxWidth) {
			currentLine += '' + word;
		} else {
			lines.push(currentLine);
			currentLine = word;
		}
	}
	lines.push(currentLine);
	return lines;
}

function sleep(ms){
	return new Promise(resolve => setTimeout(resolve, ms));
}

function parameterString(st,isItNested){ //escaping doesn't work??
	return ((st.trim().charAt(0) === "\"" && !/[^\\]\+/.test(st)) ? st.substring(st.indexOf("\"")+1) : ((RAM[st] === undefined) ? new EvaluatableExpression(String(st)).evaluateString() : new EvaluatableExpression(String(RAM[st])).evaluateString())).replace(/\\(?!\\)/g,(isItNested)?"\\":"");
}

function clearNReturn(){
	const ctxfillstyleofyore = ctx.fillStyle;
	ctx.fillStyle= "black";
	ctx.fillRect(0,0,canvas2d.width,canvas2d.height);
	ctx.fillStyle=ctxfillstyleofyore;	
}

function checkForLegalVariableName(checkstr){
	if (/[\+\-\*\(\)\/(\*\*)\<\>\[\]]/.test(checkstr))
		throw new Error(`Illegal variable name ${checkstr}`)
}

// do parsing (error handling should be done outside)
async function instructionParse(lne){
	const preparing = lne.split(/(?<!".*)\s+/)
	switch (preparing[0].toLowerCase()){
		// compile "shorthand" (repeat x) into an if goto loop?
		// LISTS: needed heavily to make this language turing-complete
		// dynamic command handling - that means if you put a string, let's say, in the place of a command using some Statement to denote it, it should run the command as normal.
		case "goto":
			GOTO(preparing[1])
			break;
		case "if":
			TEST(preparing[1],preparing[2],preparing[3],preparing[4])
			break;
		case "test":
			TEST(preparing[1],preparing[2],preparing[3],preparing[4])
			break;
		case "set":
			checkForLegalVariableName(preparing[1]);
			if (preparing[2].trim().charAt(0) === "\"")
				RAM[preparing[1]] = new EvaluatableExpression(preparing[2]).evaluateString()
			else
				RAM[preparing[1]] = new EvaluatableExpression(preparing[2]).evaluate()
			break;
		case "delete":
			memfree(preparing[1])
			break;
		case "sleep":
			await sleep(new EvaluatableExpression(preparing[1]).evaluate())
			break;
		case "floor":
			checkForLegalVariableName(preparing[1]);
			RAM[preparing[1]] = Math.floor(new EvaluatableExpression(preparing[2]).evaluate())
			break;
		case "ceil":
			checkForLegalVariableName(preparing[1]);
			RAM[preparing[1]] = Math.ceil(new EvaluatableExpression(preparing[2]).evaluate())
			break;
		case "pixel":
			if (preparing[4] === undefined || preparing[5] === undefined)
				setPixel(new EvaluatableExpression(preparing[1]).evaluate(),new EvaluatableExpression(preparing[2]).evaluate(),new EvaluatableExpression(preparing[3]).evaluate())
			else
				setPixelRGB(new EvaluatableExpression(preparing[1]).evaluate(),new EvaluatableExpression(preparing[2]).evaluate(),new EvaluatableExpression(preparing[3]).evaluate(),new EvaluatableExpression(preparing[4]).evaluate(),new EvaluatableExpression(preparing[5]).evaluate())
			break;
		case "pixelrc":
			setPixelRectRGB(new EvaluatableExpression(preparing[1]).evaluate(),new EvaluatableExpression(preparing[2]).evaluate(),new EvaluatableExpression(preparing[3]).evaluate(),new EvaluatableExpression(preparing[4]).evaluate(),new EvaluatableExpression(preparing[5]).evaluate(),new EvaluatableExpression(preparing[6]).evaluate(),new EvaluatableExpression(preparing[7]).evaluate())
			break;
		case "print":
			//actually parse the input
			shellEmulatorText.push(parameterString(preparing[1],false));
			
			//just print stuff
			if (shellEmulatorText.length>30)
				shellEmulatorText = shellEmulatorText.slice(1)
			clearNReturn();
			let yoffset = 26;
			for (const compconts of shellEmulatorText){
				const linespr = getLines("out >> "+compconts,canvas2d.width- 10);
				let deltayoffset = 0;
				for (let lineth = 0; lineth < linespr.length; lineth++){
					ctx.fillText(linespr[lineth].trim(), 10, lineth*26 + yoffset);
					deltayoffset+=26;
				}
				yoffset+=deltayoffset;
			}
			break;
		default:
			break; //insert library methods here 
	}
}

async function mainLoop(){
	programCounter= 0;
	
	if (LOCK){
		prepareThyselfToExit=true;
		await new Promise(function (resolve, reject) {
			(function waitforGodot(){
				if (doneExiting) return resolve();
				setTimeout(waitforGodot, 50);
			})();
		});
		prepareThyselfToExit=false;
		doneExiting=false;
	}
	LOCK=true;
	
	pause = false;
	
	shellEmulatorText = []
	ctx.fillStyle="white";
	clearNReturn();
	
	document.getElementById("run").disabled = true;
	document.getElementById("pause").disabled = false;
	
	const rawinstructions = Editor.value.split(/;+|\n+/)
	const instructions = []
	//preparsing instructions
	try{
		let iparallel = 0;
		for (let i=0;i<rawinstructions.length;i++){
			const rwit = rawinstructions[i].trim();
			const beginning = rwit.charAt(0);
			if (beginning === "#"){
				const st = rwit.split(" ")
				switch (st[0].toUpperCase().slice(1)) {
					case "MARKER":
						if (st.length > 1){
							marker2Position[st[1]] = iparallel;
							iparallel--;
						}
						break;
				}
			}else if (beginning!="~" && String(rwit).length > 0){
				instructions.push(rwit)
			}else
				iparallel--;
			iparallel++;
		}
	}catch(exc){
		throwError(exc);
	}
	
	//stepcounter 4 certain things
	let stepcounter = 0;
	const lins = document.getElementById("whichline");
	
	//actually running stuff
	while (programCounter<instructions.length) {
		try{
			if (prepareThyselfToExit)
				break;
			if (!pause || stepInstruction){
				lins.textContent = `Executing Line ${programCounter}`
				await instructionParse(instructions[programCounter]);
				if (!pcdirty)
					programCounter++;
				if (stepcounter< 16383)
					stepcounter++;
				else{
					stepcounter = 0;
					await sleep();
				}
				pcdirty = false;
				stepInstruction = false;
			}else
				await sleep(63);
		}catch(ex){
			throwError(`${ex}, Statement: \"${instructions[programCounter]}\"`);
			break;
		}
	}
	try{
		document.getElementById("whichline").textContent = "Done Executing"
		pauseButton.disabled = true;
		runButton.disabled = true;
	}catch(err){
		throwError(err)
	}
	prepareThyselfToExit=false;
	LOCK=false;
	doneExiting = true;
}
async function pauseButtonDoSomething(y){
	pause = (y==="yes");
	if (pause){
		pauseButton.disabled = true;
		runButton.disabled = false;
		stepButton.disabled = false;
		document.getElementById("whichline").textContent = `Executing Line ${programCounter} (halted)`
	}else{
		pauseButton.disabled = false;
		runButton.disabled = true;
		stepButton.disabled = true;
	}
}
async function stepFunctionButton(){
	stepInstruction = true;
}

ctx.font = "20px courier";
ctx.fillStyle = "red";
ctx.fillStyle = "white";
clearNReturn();
ctx.fillText("Welcome. Press Start to run the code in the editor on the left.", 20, canvas2d.width/2); //debug text: if not drawn, script has errored

/*

This code is the intellectual property of Photonist, also known as electronicglue.


MIT License

Copyright (c) 2026 electronicglue

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/