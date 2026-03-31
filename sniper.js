const CryptoJS = require("crypto-js");
const axios = require("axios");

const key = "482a3130343236313133373539303530";
const iv = "bcca44a839843642";

async function huntM3U8(tmdbId) {
    console.log(`[FOX-SNIPER] TARGET_LOCKED: ${tmdbId}`);
    try {
        // Kita ganti target ke .pro karena lebih jarang nge-block IP Ngrok
        const target = `https://vidsrc.pro/embed/movie/${tmdbId}`;
        
        const res = await axios.get(target, {
            headers: { 
                'Referer': 'https://vidsrc.pro/',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36'
            },
            timeout: 5000 // Maksimal nunggu 5 detik, biar gak gantung!
        });

        const html = res.data;

        // --- THE "X-RAY" REGEX ---
        const secret = 
            html.match(/data-config="([^"]+)"/)?.[1] || 
            html.match(/v-config="([^"]+)"/)?.[1] ||
            html.match(/#config"[:\s]+"([^"]+)"/)?.[1];

        if (secret) {
            const bytes = CryptoJS.AES.decrypt(secret, CryptoJS.enc.Utf8.parse(key), {
                iv: CryptoJS.enc.Utf8.parse(iv),
                mode: CryptoJS.mode.CBC,
                padding: CryptoJS.pad.Pkcs7
            });
            const decrypted = bytes.toString(CryptoJS.enc.Utf8);
            if (decrypted && decrypted.startsWith('http')) {
                console.log("[FOX-SNIPER] STATUS: UNLOCKED_SUCCESSFULLY");
                return decrypted;
            }
        }

        // Kalau AES gagal, cari link m3u8 mentah yang mungkin bocor
        const rawM3u8 = html.match(/file":"(https?:\/\/[^"]+\.m3u8[^"]*)"/)?.[1];
        if (rawM3u8) {
            console.log("[FOX-SNIPER] STATUS: RAW_LEAK_FOUND");
            return rawM3u8.replace(/\\/g, '');
        }

        console.warn("[FOX-SNIPER] STATUS: TARGET_EMPTY_OR_PROTECTED");
        return "SOURCE_NOT_FOUND_BRO";

    } catch (err) {
        console.error("[FOX-SNIPER-FAIL]", err.message);
        // Kalau error 'timeout', berarti IP lo beneran kena block
        return null;
    }
}

module.exports = { huntM3U8 };