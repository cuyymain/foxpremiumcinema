require('dotenv').config();
const express = require('express');
const axios = require('axios');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const AdmZip = require('adm-zip');
const sniper = require('./sniper');

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.TMDB_API_KEY;
const SUBDL_API_KEY = process.env.SUBDL_API_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

const SUB_DIR = path.join(__dirname, 'public', 'subs');
if (!fs.existsSync(SUB_DIR)) fs.mkdirSync(SUB_DIR, { recursive: true });

app.use(cors({
    origin: '*',
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'ngrok-skip-browser-warning']
}));

app.get('/api/vidsrc-raw/:tmdbId', async (req, res) => {
    const link = await sniper.huntM3U8(req.params.tmdbId);
    if(link) res.json({ status: "SUCCESS", m3u8: link });
    else res.status(500).json({ status: "FAILED" });
});

app.use(express.json());
const publicPath = path.join(__dirname, 'public');
app.use(express.static(publicPath));


app.get('/api/proxy', async (req, res) => {
    const targetUrl = req.query.url;
    if (!targetUrl) return res.status(400).send('No URL provided');
    try {
        const response = await axios.get(targetUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Referer': 'https://www.google.com/',
                'Origin': 'https://www.google.com'
            },
            timeout: 10000
        });
        res.set('Access-Control-Allow-Origin', '*');
        res.set('Content-Type', response.headers['content-type']);
        res.send(response.data);
    } catch (error) {
        console.error('[PROXY-ERROR]', error.message);
        res.status(500).send('Proxy failed to fetch target');
    }
});


async function translateSubWithAI(srtContent) {
    try {
        console.log(`[FOX-AI] PROSES TRANSLATE MULAI...`);
        const lines = srtContent.split('\n').filter(line => line.trim() !== ""); 
        let translatedResult = "";
        const chunkSize = 150; 

        for (let i = 0; i < lines.length; i += chunkSize) {
            const chunk = lines.slice(i, i + chunkSize).join('\n');
            const response = await axios.post(
                `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`,
                {
                    contents: [{
                        parts: [{ 
                            text: `Translate this SRT file to Indonesian (slang/casual). 
                                   STRICT RULE: DO NOT CHANGE TIMESTAMPS. RETURN ONLY RAW SRT TEXT. 
                                   Text: \n\n${chunk}` 
                        }]
                    }]
                }
            );
            
            let aiPart = response.data.candidates[0].content.parts[0].text;
            aiPart = aiPart.replace(/```srt/gi, '').replace(/```vtt/gi, '').replace(/```/g, '').trim();
            translatedResult += aiPart + "\n\n";
        }
        return translatedResult.trim();
    } catch (e) {
        console.log(`[FOX-AI-GAGAL] Error: ${e.message}`);
        return null; 
    }
}


app.get('/api/get-sub/:tmdbId', async (req, res) => {
    const { tmdbId } = req.params;
    const localSubPath = path.join(SUB_DIR, `${tmdbId}.vtt`);
    
    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('ngrok-skip-browser-warning', 'true');

    if (fs.existsSync(localSubPath)) {
        const existingData = fs.readFileSync(localSubPath, 'utf8');
        if (existingData.includes("Belum Tersedia") || existingData.length < 100) {
            console.log(`[FOX-DESTROYER] File zonk dideteksi untuk ${tmdbId}. MENGHANCURKAN...`);
            fs.unlinkSync(localSubPath);
        } else {
            console.log(`[FOX-GUDANG] File valid ditemukan: ${tmdbId}`);
            return res.sendFile(localSubPath);
        }
    }

    try {
        console.log(`[FOX-HUNT] Mencari subtitle baru: ${tmdbId}`);
        let subdlUrl = `https://api.subdl.com/api/v1/subtitles?api_key=${SUBDL_API_KEY}&tmdb_id=${tmdbId}&languages=ID&subs_per_page=1`;
        let searchRes = await axios.get(subdlUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        let isAIRequired = false;

        if (!searchRes.data.status || searchRes.data.subtitles.length === 0) {
            subdlUrl = `https://api.subdl.com/api/v1/subtitles?api_key=${SUBDL_API_KEY}&tmdb_id=${tmdbId}&languages=EN&subs_per_page=1`;
            searchRes = await axios.get(subdlUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
            isAIRequired = true;
        }

        if (searchRes.data.status && searchRes.data.subtitles.length > 0) {
            const dlUrl = `https://dl.subdl.com${searchRes.data.subtitles[0].url}`;
            const zipBuffer = await axios({ url: dlUrl, method: 'GET', responseType: 'arraybuffer', headers: { 'User-Agent': 'Mozilla/5.0' } });
            const zip = new AdmZip(zipBuffer.data);
            const srtEntry = zip.getEntries().find(e => e.entryName.toLowerCase().endsWith('.srt') && !e.entryName.includes('__MACOSX'));

            if (srtEntry) {
                let srtContent = srtEntry.getData().toString('utf8');
                if (isAIRequired) {
                    const aiResult = await translateSubWithAI(srtContent);
                    if (!aiResult) throw new Error("AI Gagal nerjemahin");
                    srtContent = aiResult;
                }

                const vttContent = "WEBVTT\n\n" + srtContent
                    .replace(/\r\n/g, '\n')
                    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
                
                fs.writeFileSync(localSubPath, vttContent, 'utf8');
                console.log(`[FOX-SUKSES] ${isAIRequired ? 'AI' : 'ORIGINAL'} Subtitle Saved!`);
                return res.send(vttContent);
            }
        }
    } catch (e) { 
        console.log(`[FOX-ERROR] ${e.message}`); 
    }
    
    res.send("WEBVTT\n\n1\n00:00:01.000 --> 00:00:05.000\n[FOX] Subtitle Belum Tersedia. Coba Refresh atau Pilih Server Lain.");
});

app.get('/api/movies/:type', async (req, res) => {
    const { type } = req.params;
    const { page = 1, query, genre } = req.query;
    
    let apiUrl = `https://api.themoviedb.org/3/movie/popular`;
    let params = { 
        api_key: API_KEY, 
        language: 'id-ID', 
        page, 
        region: 'ID' 
    };

   
    if (type === 'search' && query) {
        apiUrl = `https://api.themoviedb.org/3/search/movie`;
        params.query = query;
    } 
    else if (type === 'discover') {
        apiUrl = `https://api.themoviedb.org/3/discover/movie`;
     
        if (genre && genre !== 'all') {
            params.with_genres = genre;
        }
    }

    try {
        const response = await axios.get(apiUrl, { params });
        res.json(response.data.results || []);
    } catch (error) { 
        console.error("[TMDB-ERROR]", error.message);
        res.status(500).json({ error: "TMDB Error" }); 
    }
});


app.get(/.*/, (req, res) => {
    const indexPath = path.join(publicPath, 'index.html');
    if (fs.existsSync(indexPath)) res.sendFile(indexPath);
    else res.status(404).send("File index.html gak ketemu!");
});

app.listen(PORT, () => console.log(`🚀 FOX SYSTEM ONLINE: http://localhost:${PORT}`));