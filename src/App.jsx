import { useState, useEffect, useRef } from 'react';
import jsPDF from 'jspdf';

const ONE_HOUR = 60 * 60 * 1000;
const AI_ENDPOINT = 'http://localhost:3002/analyze-video';

export default function App() {
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState('Ready');
  const [time, setTime] = useState('00:00');
  const [automations, setAutomations] = useState([]);
  const [showReport, setShowReport] = useState(false);

  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const startTimeRef = useRef(0);
  const elapsedRef = useRef(0);
  const timerIdRef = useRef(null);
  const streamRef = useRef(null);
  const flushTimerRef = useRef(null);

  const flushChunk = async (isFinal = false) => {
    if (!chunksRef.current.length) {
      if (isFinal) setStatus('Stopped');
      return;
    }

    const blob = new Blob(chunksRef.current, { type: 'video/webm;codecs=vp9' });
    chunksRef.current = [];

    const form = new FormData();
    const name = `segment_${Date.now()}.webm`;
    form.append('video', blob, name);

    try {
      setStatus(isFinal ? 'Generating report...' : 'Analyzing...');
      const res = await fetch(AI_ENDPOINT, { method: 'POST', body: form });
      const result = await res.json();

      if (result.error) throw new Error(result.error);

      if (result.automations && result.automations.length > 0) {
        setAutomations(prev => [...prev, ...result.automations]);
        setShowReport(true);
      }

      setStatus(isFinal ? 'Stopped' : 'Recording...');
    } catch (e) {
      console.error('AI request failed:', e);
      setStatus(`Error: ${e.message}`);
    }
  };

  const startRecorder = (stream) => {
    streamRef.current = stream;
    const recorder = new MediaRecorder(stream, { mimeType: 'video/mp4; codecs=avc1' });
    recorderRef.current = recorder;
    chunksRef.current = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = async () => {
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      await flushChunk(true);
      stream.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    };

    const scheduleFlush = () => {
      if (recorder.state === 'recording') {
        recorder.requestData();
        flushTimerRef.current = setTimeout(scheduleFlush, ONE_HOUR);
      }
    };

    recorder.start();
    flushTimerRef.current = setTimeout(scheduleFlush, ONE_HOUR);
  };

  const start = async () => {
    setStatus('Getting screen...');
    try {
      const source = await window.electronAPI.getScreenSource();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          mandatory: {
            chromeMediaSource: 'desktop',
            chromeMediaSourceId: source.id,
          },
        },
        audio: false,
      });

      setAutomations([]);
      setShowReport(false);
      chunksRef.current = [];
      startRecorder(stream);
      setRecording(true);
      setPaused(false);
      elapsedRef.current = 0;
      setTime('00:00');
      setStatus('Recording...');
    } catch (e) {
      setStatus(`Error: ${e.message}`);
    }
  };

  const stop = () => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.requestData();
      setTimeout(() => recorderRef.current?.stop(), 500);
    }
    setRecording(false);
  };

  const togglePause = () => {
    if (!recorderRef.current) return;
    if (paused) {
      recorderRef.current.resume();
      setPaused(false);
      setStatus('Recording...');
    } else {
      recorderRef.current.requestData();
      recorderRef.current.pause();
      setPaused(true);
      setStatus('Paused');
    }
  };

  useEffect(() => {
    if (recording && !paused) {
      startTimeRef.current = Date.now();
      const id = setInterval(() => {
        const diff = Math.floor((Date.now() - startTimeRef.current) / 1000) + elapsedRef.current;
        const mins = String(Math.floor(diff / 60)).padStart(2, '0');
        const secs = String(diff % 60).padStart(2, '0');
        setTime(`${mins}:${secs}`);
      }, 200);
      timerIdRef.current = id;
      return () => clearInterval(id);
    } else if (recording && paused) {
      elapsedRef.current += Math.floor((Date.now() - startTimeRef.current) / 1000);
    }
  }, [recording, paused]);

  const exportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('Automation Report', 20, 20);
    automations.forEach((a, i) => {
      doc.setFontSize(12);
      doc.text(`${i + 1}. ${a.task} (${a.count}×)`, 20, 30 + i * 10);
    });
    doc.save('automation-report.pdf');
  };

  const timeStr = time.padStart(5, '0');
  const [m1, m2, , s1, s2] = timeStr.split('');

  return (
    <div className="flex h-screen flex-col items-center justify-center gap-6 bg-black text-white p-6">
      <h1 className="text-3xl text-amber-50">Smart Recorder</h1>

      <div className="flex gap-1 text-5xl font-mono">
        <span className="w-14 border bg-blue-50 text-black text-center">{m1}</span>
        <span className="w-14 border bg-blue-50 text-black text-center">{m2}</span>
        <span>:</span>
        <span className="w-14 border bg-blue-50 text-black text-center">{s1}</span>
        <span className="w-14 border bg-blue-50 text-black text-center">{s2}</span>
      </div>

      <div className="flex gap-4">
        <button onClick={start} disabled={recording} className="rounded px-6 py-3 bg-amber-600 text-amber-50 disabled:opacity-50">
          Record
        </button>
        <button onClick={togglePause} disabled={!recording} className="rounded px-6 py-3 bg-green-600 text-amber-50 disabled:opacity-50">
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button onClick={stop} disabled={!recording} className="rounded px-6 py-3 bg-red-700 text-amber-50 disabled:opacity-50">
          Stop
        </button>
      </div>

      <div className="text-sm text-amber-200">{status}</div>

      {showReport && (
        <div className="fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-50 p-6" onClick={() => setShowReport(false)}>
          <div className="bg-gradient-to-br from-gray-900 to-gray-800 p-8 rounded-xl max-w-2xl w-full max-h-full overflow-y-auto shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-amber-400">Automation Report</h2>
              <button onClick={() => setShowReport(false)} className="text-gray-400 hover:text-white text-2xl">×</button>
            </div>

            <p className="text-lg text-gray-300 mb-6">
              Here are the <strong className="text-amber-300">most frequent tasks</strong> you performed.
            </p>

            <div className="space-y-4">
              {automations.length > 0 ? (
                automations.map((item, i) => (
                  <div key={i} className="bg-gray-700 p-4 rounded-lg border border-amber-500/30 flex justify-between items-center">
                    <span className="text-green-300 font-medium">{i + 1}. {item.task}</span>
                    <span className="text-amber-400 text-sm font-mono">({item.count}×)</span>
                  </div>
                ))
              ) : (
                <p className="text-gray-400">No automations detected.</p>
              )}
            </div>

            <div className="mt-8 flex gap-4 justify-center">
              <button onClick={() => {
                const text = automations.map((a, i) => `${i + 1}. ${a.task} (${a.count}×)`).join('\n');
                navigator.clipboard.writeText(text);
              }} className="px-6 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700">
                Copy Report
              </button>
              <button onClick={exportPDF} className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                Export PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}