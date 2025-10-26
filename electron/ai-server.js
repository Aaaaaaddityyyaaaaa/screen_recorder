import express from 'express';
import multer from 'multer';
import cors from 'cors';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const app = express();
app.use(cors());
app.use(express.json());

// Save uploads with original extension in uploads folder
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'uploads/'),
  filename: (req, file, cb) => {
    // Ensure unique filename by prefixing timestamp
    const ext = path.extname(file.originalname); // .webm or .mp4
    const name = `video_${Date.now()}${ext}`;
    cb(null, name);
  }
});
const upload = multer({ storage });

const PYTHON_SCRIPT = 'video_ai.py';
const ELECTRON_ROOT = path.resolve('D:\\screen_recorder\\screenRecorder\\electron');

app.post('/analyze-video', upload.single('video'), async (req, res) => {
  const videoPath = req.file.path;
  const stats = fs.statSync(videoPath);
  console.log(`Received video: ${req.file.originalname} (${stats.size} bytes)`);

  if (stats.size < 1000) {
    fs.unlinkSync(videoPath);
    return res.status(400).json({ error: 'Video too small — did you record?' });
  }

  try {
    const result = await new Promise((resolve, reject) => {
      const proc = spawn('python', [PYTHON_SCRIPT, videoPath], {
        cwd: ELECTRON_ROOT,
        shell: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', d => {
        const chunk = d.toString();
        stdout += chunk;
        process.stdout.write('[PY] ' + chunk);
      });
      proc.stderr.on('data', d => {
        const chunk = d.toString();
        stderr += chunk;
        process.stderr.write('[PY ERR] ' + chunk);
      });

      proc.on('close', code => {
        if (code === 0) resolve(stdout);
        else reject(new Error(`Python exited with code ${code}\n${stderr}`));
      });
    });

    let jsonStr = result.trim();
    const jsonMatch = jsonStr.match(/\[[\s\S]*\]/);
    if (!jsonMatch) throw new Error('No JSON array in output');

    const automations = JSON.parse(jsonMatch[0]);
    fs.unlinkSync(videoPath);
    res.json({ automations });

  } catch (e) {
    console.error('Video AI Error:', e.message);
    res.status(500).json({ error: e.message });
  }
});

app.listen(3002, () => {
  console.log('Video AI server on http://localhost:3002');
});
