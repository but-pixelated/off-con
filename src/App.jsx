import React, { useMemo, useRef, useState, useEffect } from "react";
import JSZip from "jszip";
import { jsPDF } from "jspdf";
import { Download, FileDown, Images, FileImage, FileUp, RefreshCw, Settings, X, Sun, Moon, AlertTriangle, Loader2 } from "lucide-react";
import * as pdfjs from "pdfjs-dist";
// @ts-ignore
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;

// --- UTILITY FUNCTIONS (Largely unchanged, but essential) ---

function bytesToReadable(n) {
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(1)} ${u[i]}`;
}

async function fileToDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

async function fileToArrayBuffer(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsArrayBuffer(file);
  });
}

async function loadImageBitmap(dataURL) {
  const img = await new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = dataURL;
  });
  return await createImageBitmap(img);
}

// --- CORE CONVERSION LOGIC (Unchanged) ---

async function convertImage(file, { format, quality, width, height, background }) {
  const url = await fileToDataURL(file);
  const bmp = await loadImageBitmap(url);
  let w = width || bmp.width;
  let h = height || bmp.height;
  if (width && height === null) { h = Math.round((bmp.height / bmp.width) * width); }
  if (height && width === null) { w = Math.round((bmp.width / bmp.height) * height); }
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");
  if ((format === "image/jpeg" || format === "image/jpg") && background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(bmp, 0, 0, w, h);
  return new Promise((res) => {
    canvas.toBlob(b => res(b || new Blob()), format, quality);
  });
}

async function imagesToPDF(files, { pageSize, orientation, margin, fit, background }) {
  const doc = new jsPDF({ orientation, unit: "pt", format: pageSize });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const m = margin;
  let first = true;
  for (const f of files) {
    const url = await fileToDataURL(f.file); // Modified to access f.file
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const boxW = pageW - 2 * m;
    const boxH = pageH - 2 * m;
    let drawW = boxW, drawH = boxH;
    const imgRatio = img.width / img.height;
    const boxRatio = boxW / boxH;
    if (fit === "contain") { if (imgRatio > boxRatio) { drawW = boxW; drawH = boxW / imgRatio; } else { drawH = boxH; drawW = boxH * imgRatio; } }
    else if (fit === "cover") { if (imgRatio < boxRatio) { drawW = boxW; drawH = boxW / imgRatio; } else { drawH = boxH; drawW = boxH * imgRatio; } }
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;
    if (!first) doc.addPage();
    first = false;
    if (background) { doc.setFillColor(background); doc.rect(0, 0, pageW, pageH, "F"); }
    doc.addImage(url, undefined, x, y, drawW, drawH, undefined, "FAST");
  }
  return doc.output("blob");
}

async function pdfToImages(file, { format, quality, scale, onProgress }) {
  const ab = await fileToArrayBuffer(file.file); // Modified to access file.file
  const loadingTask = pdfjs.getDocument({ data: ab });
  const pdf = await loadingTask.promise;
  const results = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: ctx, viewport }).promise;
    const blob = await new Promise(res => canvas.toBlob(b => res(b || new Blob()), format, quality));
    const ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/avif": "avif" })[format] || "png";
    results.push({ name: `${file.file.name.replace(/\.pdf$/i, "")}_page_${p}.${ext}`, blob });
    if (onProgress) onProgress(p / pdf.numPages);
  }
  return results;
}

// --- NEW & IMPROVED UI COMPONENTS ---

function useDrag() {
  const [drag, setDrag] = useState(false);
  const onDragOver = e => { e.preventDefault(); setDrag(true); };
  const onDragLeave = e => { e.preventDefault(); setDrag(false); };
  const onDrop = e => { e.preventDefault(); setDrag(false); };
  return { drag, onDragOver, onDragLeave, onDrop };
}

function useTheme() {
    const [theme, setTheme] = useState(() => localStorage.getItem("theme") || "light");

    useEffect(() => {
        if (theme === 'dark') {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
        localStorage.setItem("theme", theme);
    }, [theme]);

    const toggleTheme = () => setTheme(prev => prev === 'light' ? 'dark' : 'light');

    return { theme, toggleTheme };
}


function Chip({ children, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors duration-200 ${
        active
          ? "bg-indigo-600 text-black"
          : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600"
      }`}
    >
      {children}
    </button>
  );
}

function Section({ title, icon, children, actions }) {
  return (
    <div className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 backdrop-blur-xl p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2 text-lg font-semibold text-slate-800 dark:text-slate-100">
          {icon}
          <span>{title}</span>
        </div>
        {actions}
      </div>
      <div className="text-slate-700 dark:text-slate-300">{children}</div>
    </div>
  );
}

function FilePreviewBadge({ fileWithPreview, onRemove }) {
  const { file, preview } = fileWithPreview;
  return (
    <div className="relative group flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2 text-slate-900 dark:text-slate-100">
      <div className="flex items-center gap-3">
        {preview ? (
          <img src={preview} alt={file.name} className="w-10 h-10 rounded-lg object-cover" />
        ) : (
          <div className="w-10 h-10 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-500 grid place-items-center">
            <FileImage className="w-5 h-5" />
          </div>
        )}
        <div>
          <div className="text-sm font-medium truncate max-w-[200px] sm:max-w-[240px]" title={file.name}>
            {file.name}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{bytesToReadable(file.size)}</div>
        </div>
      </div>
      <button onClick={onRemove} title="Remove file" className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-full bg-slate-500/20 hover:bg-slate-500/40">
        <X className="w-3 h-3"/>
      </button>
    </div>
  );
}

function CustomInput(props) {
    return <input {...props} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 p-2 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"/>
}

function CustomSelect(props) {
    return <select {...props} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 p-2 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"/>
}

function CustomRange({ value, onChange, ...props }) {
    const percentage = Math.round(((value - props.min) / (props.max - props.min)) * 100);
    const style = { background: `linear-gradient(to right, #4f46e5 ${percentage}%, #e2e8f0 ${percentage}%)` };
    const darkStyle = { background: `linear-gradient(to right, #4f46e5 ${percentage}%, #475569 ${percentage}%)` };

    return (
        <input 
            type="range"
            value={value}
            onChange={onChange}
            style={document.documentElement.classList.contains('dark') ? darkStyle : style}
            className="w-full h-2 rounded-lg appearance-none cursor-pointer range-thumb"
            {...props}
        />
    )
}

// --- MAIN APPLICATION COMPONENT ---

export default function ConverterApp() {
  const [mode, setMode] = useState("img2img");
  const [files, setFiles] = useState([]);
  const [result, setResult] = useState([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);

  const { theme, toggleTheme } = useTheme();

  // --- State for Settings ---
  const [imgFormat, setImgFormat] = useState("image/webp");
  const [imgQuality, setImgQuality] = useState(0.92);
  const [imgWidth, setImgWidth] = useState(0);
  const [imgHeight, setImgHeight] = useState(0);
  const [imgBg, setImgBg] = useState("#ffffff");

  const [pdfSize, setPdfSize] = useState("a4");
  const [pdfOrient, setPdfOrient] = useState("portrait");
  const [pdfMargin, setPdfMargin] = useState(24);
  const [pdfFit, setPdfFit] = useState("contain");
  const [pdfBg, setPdfBg] = useState("#ffffff");

  const [p2iFormat, setP2iFormat] = useState("image/png");
  const [p2iQuality, setP2iQuality] = useState(0.92);
  const [p2iScale, setP2iScale] = useState(2);

  const { drag, onDragOver, onDragLeave, onDrop } = useDrag();
  const fileInputRef = useRef(null);

  const acceptByMode = useMemo(() => {
    if (mode === "img2img" || mode === "img2pdf") return { "image/*": [".png", ".jpg", ".jpeg", ".webp", ".avif", ".bmp"] };
    if (mode === "pdf2img") return { "application/pdf": [".pdf"] };
    return {};
  }, [mode]);

  const pickFiles = () => fileInputRef.current?.click();

  const handleFiles = (e) => {
    const fileList = e.target.files || e.dataTransfer.files;
    const newFiles = [...fileList].map(file => ({
        id: crypto.randomUUID(),
        file: file,
        preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null
    }));
    
    if (mode === 'pdf2img') {
        setFiles(newFiles.slice(0,1)); // Only one PDF at a time
    } else {
        setFiles(prev => [...prev, ...newFiles]);
    }
  };

  const removeFile = (id) => {
    const fileToRemove = files.find(f => f.id === id);
    if(fileToRemove && fileToRemove.preview){
        URL.revokeObjectURL(fileToRemove.preview);
    }
    setFiles(prev => prev.filter(f => f.id !== id));
  }

  const resetAll = () => {
    files.forEach(f => { if(f.preview) URL.revokeObjectURL(f.preview) });
    setFiles([]);
    setResult([]);
    setProgress(0);
    setError(null);
  };
  
  const handleModeChange = (newMode) => {
    resetAll();
    setMode(newMode);
  }

  const run = async () => {
    if (!files.length) return;
    setBusy(true);
    setResult([]);
    setProgress(0);
    setError(null);

    try {
      if (mode === "img2img") {
        const out = [];
        let i = 0;
        for (const f of files) {
          const blob = await convertImage(f.file, { format: imgFormat, quality: imgQuality, width: imgWidth || null, height: imgHeight || null, background: imgFormat.includes("jpeg") ? imgBg : undefined });
          const ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/avif": "avif" })[imgFormat] || "img";
          out.push({ name: `${f.file.name.replace(/\.[^.]+$/, "")}.${ext}`, blob });
          i++; setProgress(i / files.length);
        }
        setResult(out);
      }
      if (mode === "img2pdf") {
        const sortedFiles = [...files].sort((a, b) => a.file.name.localeCompare(b.file.name));
        const blob = await imagesToPDF(sortedFiles, { pageSize: pdfSize, orientation: pdfOrient, margin: pdfMargin, fit: pdfFit, background: pdfBg });
        setResult([{ name: "converted.pdf", blob }]);
        setProgress(1);
      }
      if (mode === "pdf2img") {
        const out = await pdfToImages(files[0], { format: p2iFormat, quality: p2iQuality, scale: p2iScale, onProgress: setProgress });
        setResult(out);
      }
    } catch (err) {
      setError(err?.message || "An unknown error occurred during conversion.");
    } finally {
      setBusy(false);
    }
  };

  const downloadOne = (name, blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const downloadAll = async () => {
    const zip = new JSZip();
    for (const r of result) { zip.file(r.name, r.blob); }
    const blob = await zip.generateAsync({ type: "blob" });
    downloadOne("converted_files.zip", blob);
  };

  return (
    <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 flex min-h-dvh flex-col">
        {/* --- HEADER --- */}
        <header className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white grid place-items-center shadow-md shadow-indigo-500/20">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold leading-tight tracking-tight text-slate-800 dark:text-slate-100">Offline Converter</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">No signup • No upload • Purely client-side</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <nav className="hidden md:flex gap-2">
                <Chip active={mode === "img2img"} onClick={() => handleModeChange("img2img")}>Image → Image</Chip>
                <Chip active={mode === "img2pdf"} onClick={() => handleModeChange("img2pdf")}>Image(s) → PDF</Chip>
                <Chip active={mode === "pdf2img"} onClick={() => handleModeChange("pdf2img")}>PDF → Images</Chip>
            </nav>
            <button onClick={toggleTheme} title="Toggle theme" className="ml-2 p-2 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors">
                {theme === 'light' ? <Moon className="w-5 h-5"/> : <Sun className="w-5 h-5"/>}
            </button>
          </div>
        </header>

        <main className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* --- LEFT COLUMN: INPUT & SETTINGS --- */}
          <div className="flex flex-col gap-6">
            <div
              className={`rounded-2xl border-2 ${drag ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20" : "border-dashed border-slate-300 dark:border-slate-700 bg-slate-100/50 dark:bg-slate-800/20"} backdrop-blur-xl transition-colors duration-300`}
              onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={(e) => { onDrop(e); handleFiles(e); }}>
              <div className="p-6 text-center">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 grid place-items-center mb-4 border border-slate-300 dark:border-slate-600">
                  {mode === "pdf2img" ? <FileImage className="w-7 h-7" /> : <Images className="w-7 h-7" />}
                </div>
                <p className="text-lg font-semibold text-slate-800 dark:text-slate-200">Drop your {mode === "pdf2img" ? "PDF file" : "image(s)"} here</p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">or</p>
                <div className="mt-4">
                  <button onClick={pickFiles} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 text-black px-5 py-2.5 font-semibold hover:bg-indigo-700 transition-colors shadow-sm">
                    <FileUp className="w-4 h-4" /> Choose Files
                  </button>
                  <input ref={fileInputRef} type="file" multiple={mode !== "pdf2img"} accept={Object.keys(acceptByMode).join(",")} className="hidden" onChange={handleFiles} />
                </div>
              </div>
            </div>
            
            {!!files.length && (
              <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white/30 dark:bg-slate-900/30">
                <div className="flex justify-between items-center mb-3">
                    <h3 className="font-semibold text-slate-800 dark:text-slate-100">Selected Files ({files.length})</h3>
                    <button onClick={resetAll} className="text-sm text-indigo-600 dark:text-indigo-400 hover:underline">Clear all</button>
                </div>
                <div className="max-h-60 overflow-y-auto pr-2 space-y-2">
                    {files.map((f) => (<FilePreviewBadge key={f.id} fileWithPreview={f} onRemove={() => removeFile(f.id)} />))}
                </div>
              </div>
            )}
            
            <Section title="Settings" icon={<Settings className="w-5 h-5" />}>
              {/* --- IMG2IMG SETTINGS --- */}
              {mode === "img2img" && (
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium">Target Format</label>
                    <CustomSelect value={imgFormat} onChange={e => setImgFormat(e.target.value)}>
                      <option value="image/png">PNG</option>
                      <option value="image/jpeg">JPEG</option>
                      <option value="image/webp">WebP</option>
                      <option value="image/avif">AVIF</option>
                    </CustomSelect>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Quality</label>
                    <CustomRange min={0.4} max={1} step={0.02} value={imgQuality} onChange={e => setImgQuality(parseFloat(e.target.value))} />
                    <div className="text-xs text-slate-500 dark:text-slate-400 text-right">{Math.round(imgQuality * 100)}%</div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm font-medium">Width (px)</label>
                      <CustomInput type="number" placeholder="auto" value={imgWidth || ""} onChange={e => setImgWidth(e.target.value ? parseInt(e.target.value) : 0)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Height (px)</label>
                      <CustomInput type="number" placeholder="auto" value={imgHeight || ""} onChange={e => setImgHeight(e.target.value ? parseInt(e.target.value) : 0)} />
                    </div>
                  </div>
                  {imgFormat.includes("jpeg") && (
                    <div>
                      <label className="text-sm font-medium">Background for transparency</label>
                      <CustomInput type="color" value={imgBg} onChange={e => setImgBg(e.target.value)} className="w-full h-10 p-1"/>
                    </div>
                  )}
                </div>
              )}
              {/* --- IMG2PDF SETTINGS --- */}
              {mode === "img2pdf" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="text-sm font-medium">Page Size</label>
                        <CustomSelect value={pdfSize} onChange={e => setPdfSize(e.target.value)}>
                            <option value="a4">A4</option>
                            <option value="letter">Letter</option>
                            <option value="a3">A3</option><option value="a5">A5</option>
                        </CustomSelect>
                    </div>
                    <div>
                        <label className="text-sm font-medium">Orientation</label>
                        <CustomSelect value={pdfOrient} onChange={e => setPdfOrient(e.target.value)}>
                            <option value="portrait">Portrait</option>
                            <option value="landscape">Landscape</option>
                        </CustomSelect>
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Margin (pt)</label>
                    <CustomInput type="number" value={pdfMargin} onChange={e => setPdfMargin(parseInt(e.target.value) || 0)} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Image Fit</label>
                    <CustomSelect value={pdfFit} onChange={e => setPdfFit(e.target.value)}>
                      <option value="contain">Contain</option>
                      <option value="cover">Cover</option>
                    </CustomSelect>
                  </div>
                  <div>
                      <label className="text-sm font-medium">Page Background</label>
                      <CustomInput type="color" value={pdfBg} onChange={e => setPdfBg(e.target.value)} className="w-full h-10 p-1"/>
                  </div>
                </div>
              )}
              {/* --- PDF2IMG SETTINGS --- */}
              {mode === "pdf2img" && (
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium">Output Format</label>
                    <CustomSelect value={p2iFormat} onChange={e => setP2iFormat(e.target.value)}>
                      <option value="image/png">PNG</option>
                      <option value="image/jpeg">JPEG</option>
                      <option value="image/webp">WebP</option>
                      <option value="image/avif">AVIF</option>
                    </CustomSelect>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Quality</label>
                    <CustomRange min={0.4} max={1} step={0.02} value={p2iQuality} onChange={e => setP2iQuality(parseFloat(e.target.value))} />
                    <div className="text-xs text-slate-500 dark:text-slate-400 text-right">{Math.round(p2iQuality * 100)}%</div>
                  </div>
                  <div>
                    <label className="text-sm font-medium" title="Higher scale means better resolution but larger file size.">Scale (Resolution)</label>
                    <CustomRange min={1} max={4} step={0.5} value={p2iScale} onChange={e => setP2iScale(parseFloat(e.target.value))} />
                    <div className="text-xs text-slate-500 dark:text-slate-400 text-right">×{p2iScale}</div>
                  </div>
                </div>
              )}
            </Section>
          </div>
          
          {/* --- RIGHT COLUMN: ACTIONS & OUTPUT --- */}
          <div className="flex flex-col gap-6">
            <Section title="Actions" icon={<Download className="w-5 h-5" />}>
              <div className="space-y-3">
                <button onClick={run} disabled={busy || !files.length} className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 dark:disabled:text-slate-400 transition-colors">
                  {busy ? <Loader2 className="w-5 h-5 animate-spin"/> : null}
                  {busy ? `Converting… ${Math.round(progress*100)}%` : "Convert Now"}
                </button>
                <button onClick={resetAll} disabled={busy || (!files.length && !result.length)} className="w-full rounded-xl px-4 py-3 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 disabled:opacity-50 transition-colors">
                  Reset
                </button>
              </div>
            </Section>
            
            <Section title="Output" icon={<FileDown className="w-5 h-5" />}>
                {error && (
                    <div className="p-3 rounded-lg bg-red-100 dark:bg-red-900/30 border border-red-300 dark:border-red-700 text-red-800 dark:text-red-200">
                        <div className="flex items-center gap-2">
                            <AlertTriangle className="w-5 h-5"/>
                            <p className="text-sm font-medium">Conversion Failed</p>
                        </div>
                        <p className="text-xs mt-1 ml-7">{error}</p>
                    </div>
                )}
                {!result.length && !busy ? (
                    <div className="text-sm text-center py-8 text-slate-500 dark:text-slate-400">
                        <p>No output yet.</p>
                        <p>Your converted files will appear here.</p>
                    </div>
                ) : null}
                {busy && !result.length ? (
                    <div className="text-sm text-center py-8 text-slate-500 dark:text-slate-400">
                        <p>Processing files...</p>
                        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                            <div className="h-full bg-indigo-600 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
                        </div>
                    </div>
                ): null}
                {!!result.length && (
                    <div className="space-y-3">
                        {result.length > 1 && (
                            <button onClick={downloadAll} className="w-full rounded-xl px-4 py-3 bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-2 font-semibold">
                                <Download className="w-4 h-4" /> Download All (.zip)
                            </button>
                        )}
                        <div className="max-h-96 overflow-y-auto pr-2 space-y-2">
                        {result.map((r, i) => (
                            <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/50 p-3">
                            <div className="text-sm font-medium truncate" title={r.name}>{r.name}</div>
                            <button onClick={() => downloadOne(r.name, r.blob)} className="inline-flex items-center gap-2 rounded-lg bg-slate-100 dark:bg-slate-700 px-3 py-1.5 hover:bg-slate-200 dark:hover:bg-slate-600 text-sm text-slate-800 dark:text-slate-200 font-medium">
                                <Download className="w-4 h-4" />
                            </button>
                            </div>
                        ))}
                        </div>
                    </div>
                )}
            </Section>
          </div>
        </main>
      </div>
    </div>
  );
}
