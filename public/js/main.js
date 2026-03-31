
const movieGrid = document.getElementById('movie-grid');
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const modal = document.getElementById('movie-modal');
const closeBtn = document.querySelector('.close-btn');
const playBtn = document.getElementById('play-btn');
const videoSection = document.getElementById('video-section');
const modalInfoBody = document.getElementById('modal-info-body');
const videoContainer = document.getElementById('video-container');

const IMG_PATH = 'https://image.tmdb.org/t/p/w500';
let currentMovies = []; 
let currentPage = 1;
let isFetching = false; 
let currentGenre = 'all'; 
window.currentMovieId = null;

window._originalOpen = window.open; 

setInterval(() => {
    window.open = function(url, target) {
        const myAds = ["conductivebreeds.com", "shrinkme.io", "highrevenuegate.com", "adsterr"];
        if (url && myAds.some(domain => url.toLowerCase().includes(domain))) {
            return window._originalOpen(url, target);
        }
        console.warn("[FOX-SYSTEM] EXTERNAL_POPUP_ZAPPED!"); 
        return null; 
    };
}, 100);

document.addEventListener('visibilitychange', function(e) {
    if (document.hidden) {
        e.stopImmediatePropagation();
    }
}, true);

async function fetchMovies(page = 1, isLoadMore = false) {
    if (isFetching) return;
    isFetching = true;
    const loadingText = document.getElementById('loading-text');
    if(loadingText) loadingText.style.display = 'block';

    try {
        let url = `/api/movies/discover?page=${page}`;
        if (currentGenre !== 'all') url += `&genre=${currentGenre}`;
        const res = await fetch(url);
        const data = await res.json();
        if (data && data.length > 0) {
            if (isLoadMore) { 
                currentMovies = [...currentMovies, ...data]; 
                appendMovies(data); 
            } else { 
                currentMovies = data; 
                renderMovies(data); 
            }
        }
    } catch (err) { console.error("[FOX-OFFLINE]", err); } 
    finally { 
        isFetching = false; 
        if(loadingText) loadingText.style.display = 'none';
    }
}

function renderMovies(movies) { movieGrid.innerHTML = movies.map((m, i) => createMovieCard(m, i)).join(''); }
function appendMovies(movies) {
    const offset = currentMovies.length - movies.length;
    const html = movies.map((m, i) => createMovieCard(m, offset + i)).join('');
    movieGrid.insertAdjacentHTML('beforeend', html);
}
function createMovieCard(movie, index) {
    const poster = movie.poster_path ? IMG_PATH + movie.poster_path : 'https://placehold.co/500x750/000/00FF00?text=NO+IMAGE';
    return `<div class="movie-card" onclick="openMovieDetail(${movie.id}, ${index})">
                <img src="${poster}" alt="${movie.title}">
                <div class="movie-info">
                    <h3>${movie.title}</h3>
                    <span class="rating">⭐ ${movie.vote_average.toFixed(1)}</span>
                </div>
            </div>`;
}

window.openMovieDetail = function(movieId, index) {
    const movie = currentMovies[index];
    if (!movie) return;
    window.currentMovieId = movieId;
    document.getElementById('modal-title').innerText = movie.title;
    document.getElementById('modal-img').src = movie.poster_path ? IMG_PATH + movie.poster_path : '';
    document.getElementById('modal-overview').innerText = movie.overview || "No synopsis available.";
    document.getElementById('modal-rating').innerText = `⭐ ${movie.vote_average.toFixed(1)}`;
    videoSection.style.display = "none";
    modalInfoBody.style.display = "flex";
    cleanupStream();
    modal.style.display = "block";
};

playBtn.onclick = () => {
    modalInfoBody.style.display = "none";
    videoSection.style.display = "block";
    switchServer(1, window.currentMovieId);
};

window.switchServer = async function(serverId, tmdbId) { 
    if (!tmdbId) return;
    cleanupStream();

    document.querySelectorAll('.server-btn').forEach(btn => btn.classList.remove('active'));
    const activeBtn = document.querySelector(`button[onclick*="switchServer(${serverId}"]`);
    if(activeBtn) activeBtn.classList.add('active');

    const mySubUrl = `${window.location.origin}/api/get-sub/${tmdbId}`;
    let loader = document.getElementById('v-loader') || document.createElement('div');
    loader.id = 'v-loader';
    loader.style = "position:absolute;inset:0;background:#000;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#0f0;font-family:monospace;border:2px solid #0f0;";
    loader.innerHTML = `<div class="glitch" data-text="[FOX_SYSTEM_INJECTING_AI_SUB...]">[FOX_SYSTEM_INJECTING_AI_SUB...]</div>`;
    videoContainer.appendChild(loader);

    setTimeout(async () => { 
        if(document.getElementById('v-loader')) document.getElementById('v-loader').remove();
        const subEnc = encodeURIComponent(mySubUrl);
        const subParams = `&sub_url=${subEnc}&subtitle=${subEnc}&sub_lang=id&auto_play=1`;

        try {
            const sniperRes = await fetch(`/api/vidsrc-raw/${tmdbId}`);
            const sniperData = await sniperRes.json();
            if (sniperData.status === "SUCCESS" && sniperData.m3u8 && sniperData.m3u8 !== "SOURCE_NOT_FOUND_BRO") {
                playRawM3u8(sniperData.m3u8); 
                return;
            }
        } catch (e) { console.warn("[FOX-SYSTEM] SNIPER_MISSED"); }

      
        const providers = {
            1: `https://embed.su/embed/movie/${tmdbId}`, 
            2: `https://vidbinge.com/embed/movie/${tmdbId}`, 
            3: `https://vidsrc.icu/embed/movie/${tmdbId}?${subParams}`, 
            4: `https://multiembed.mov/?video_id=${tmdbId}&tmdb=1`,
            5: `https://vidsrc.to/embed/movie/${tmdbId}?${subParams}`,
            6: `https://www.moviee.tv/embed/movie/${tmdbId}`,
            7: `https://vidsrc.cc/v2/embed/movie/${tmdbId}`,
            8: `https://fshapi.com/api/movie/${tmdbId}`,
            9: `https://api.vidsrc.pw/embed/movie/${tmdbId}`,
            10: `https://blackvid.org/embed/${tmdbId}`,
            11: `https://remote.vidsrc.me/embed/movie/${tmdbId}`,
            12: `https://netstream.today/movie/${tmdbId}`,
            13: `https://xyzplayer.com/embed/movie/${tmdbId}`,
            14: `https://vidsrc.pro/embed/movie/${tmdbId}`,
            15: `https://vidsrc.in/embed/movie/${tmdbId}`,
            16: `https://player.vidsrc.nl/embed/movie/${tmdbId}`,
            17: `https://databasegdriveplayer.xyz/player.php?tmdb=${tmdbId}`,
            18: `https://binged.live/embed/movie/${tmdbId}`,
            19: `https://streamapi.site/embed/movie/${tmdbId}`,
            20: `https://vidsrc.xyz/embed/movie/${tmdbId}?${subParams}`
        };

        const targetUrl = providers[serverId] || providers[1];
        const iframe = document.createElement('iframe');
        iframe.id = "fox-iframe"; 
        iframe.src = targetUrl; 
        
        
        iframe.style = "width:100%;height:100%;border:none;position:absolute;top:0;left:0;background:#000;";
        iframe.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture');
        iframe.setAttribute('allowfullscreen', 'true');
        iframe.setAttribute('referrerpolicy', 'no-referrer');
        videoContainer.appendChild(iframe);

        const foxShield = document.createElement('div');
        foxShield.id = "fox-shield";
        foxShield.style = "position:absolute;inset:0;z-index:999;cursor:pointer;background:rgba(0,0,0,0);";
        foxShield.onclick = function() {
            triggerRelaxedAd();
            foxShield.style.pointerEvents = "none";
            iframe.style.pointerEvents = "auto"; 
            setTimeout(() => { foxShield.style.pointerEvents = "auto"; }, 5000);
        };
        videoContainer.appendChild(foxShield);
    }, 600); 
};

function cleanupStream() { videoContainer.innerHTML = ""; }


window.playRawM3u8 = function(m3u8Url) {
    const videoContainer = document.getElementById('video-container');
    const iframe = document.getElementById('fox-iframe');
    if(iframe) iframe.style.display = 'none';
    let player = document.getElementById('fox-player');
    if(!player) {
        player = document.createElement('video');
        player.id = 'fox-player';
        player.controls = true;
        player.style = "width:100%; height:100%; background:#000; border:2px solid #0f0;";
        videoContainer.appendChild(player);
    }
    player.style.display = 'block';
    if (Hls.isSupported()) {
        const hls = new Hls();
        hls.loadSource(m3u8Url);
        hls.attachMedia(player);
        hls.on(Hls.Events.MANIFEST_PARSED, () => player.play());
    } else if (player.canPlayType('application/vnd.apple.mpegurl')) {
        player.src = m3u8Url;
        player.play();
    }
};


const AD_URL = "https://conductivebreeds.com/wtpsa3epne?key=79cf2a473643eec62a5537cda9eba51b";
let lastAdTime = 0;
const AD_COOLDOWN = 50 * 1000;
function triggerRelaxedAd() {
    const currentTime = Date.now();
    if (currentTime - lastAdTime > AD_COOLDOWN) {
        window._originalOpen(AD_URL, '_blank');
        lastAdTime = currentTime;
    }
}

window.closeModal = function() { modal.style.display = "none"; cleanupStream(); };
closeBtn.onclick = window.closeModal;
searchForm.onsubmit = async (e) => {
    e.preventDefault();
    movieGrid.innerHTML = '<div style="color:#0f0; text-align:center;">SCANNING...</div>';
    const res = await fetch(`/api/movies/search?query=${encodeURIComponent(searchInput.value)}`);
    const data = await res.json();
    currentMovies = data;
    renderMovies(data);
};
window.onscroll = async () => {
    if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 800 && !isFetching) {
        currentPage++;
        fetchMovies(currentPage, true);
    }
};


document.getElementById('genre-list').addEventListener('click', (e) => {
    
    if (e.target.classList.contains('genre-btn')) {
        
   
        document.querySelectorAll('.genre-btn').forEach(btn => btn.classList.remove('active'));
        e.target.classList.add('active');

 
        currentGenre = e.target.getAttribute('data-id');
        
  
        currentPage = 1;
        movieGrid.innerHTML = '<div style="color:#0f0; text-align:center;">FILTERING_DATABASE...</div>';
        
        
        fetchMovies(1, false); 
    }
});
document.addEventListener('DOMContentLoaded', () => fetchMovies(1));