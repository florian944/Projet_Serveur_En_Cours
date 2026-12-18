/* --- 1. HORLOGE CENTRALE --- */
function updateMainClock() {
    const now = new Date();
    document.getElementById('clock-time').textContent = now.toLocaleTimeString('fr-FR', { 
        hour: '2-digit', minute: '2-digit', second: '2-digit' 
    });
    document.getElementById('clock-date').textContent = now.toLocaleDateString('fr-FR', { 
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' 
    });
}
setInterval(updateMainClock, 1000);
updateMainClock();

/* --- 2. VOLET LATÉRAL & PARAMÈTRES --- */
const menuBtn = document.getElementById('menu-toggle');
const drawer = document.getElementById('drawer');
const settingsToggle = document.getElementById('settings-toggle');
const settingsDropdown = document.getElementById('settings-dropdown');

menuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    menuBtn.classList.toggle('active');
    drawer.classList.toggle('open');
});

settingsToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    settingsToggle.classList.toggle('active');
    settingsDropdown.classList.toggle('expanded');
});

window.addEventListener('click', (e) => {
    if (drawer.classList.contains('open') && !drawer.contains(e.target) && !menuBtn.contains(e.target)) {
        drawer.classList.remove('open');
        menuBtn.classList.remove('active');
    }
});

/* --- 3. POINTS DU GLOBE & STOCKAGE --- */
const initialPoints = [
    { title: 'Paris', lat: 48.8566, lng: 2.3522, timezone: 'Europe/Paris' },
    { title: 'Tokyo', lat: 35.6895, lng: 139.6917, timezone: 'Asia/Tokyo' },
    { title: 'New York', lat: 40.7128, lng: -74.0060, timezone: 'America/New_York' }
];

function getStoredPoints() {
    try {
        const data = localStorage.getItem('homelab_globe_points');
        return data ? JSON.parse(data) : [];
    } catch {
        return [];
    }
}

function saveCustomPoint(point) {
    const custom = getStoredPoints();
    custom.push(point);
    localStorage.setItem('homelab_globe_points', JSON.stringify(custom));
}

function getAllPoints() {
    return [...initialPoints, ...getStoredPoints()];
}

/* --- 4. RÉCUPÉRATION DE LA TEMPÉRATURE & HEURE --- */
let activePoint = null;
let activeEvent = null;
const popup = document.getElementById('info-popup');

function formatLocalTime(point) {
    const now = new Date();
    if (point.timezone) {
        try {
            return now.toLocaleTimeString('fr-FR', {
                timeZone: point.timezone,
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            });
        } catch {}
    }
    const utcTime = now.getTime() + (now.getTimezoneOffset() * 60000);
    const estimatedOffset = Math.round(point.lng / 15);
    const estDate = new Date(utcTime + (3600000 * estimatedOffset));
    return estDate.toLocaleTimeString('fr-FR', {
        hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
}

async function fetchTemperature(point) {
    if (point.temperature !== undefined) return;
    try {
        const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${point.lat}&longitude=${point.lng}&current=temperature_2m`);
        const data = await res.json();
        if (data && data.current && data.current.temperature_2m !== undefined) {
            point.temperature = `${Math.round(data.current.temperature_2m)} °C`;
        } else {
            point.temperature = '-- °C';
        }
    } catch {
        point.temperature = '-- °C';
    }
    if (activePoint === point) {
        renderPopup();
    }
}

function renderPopup() {
    if (!activePoint || !activeEvent) return;
    const tempDisplay = activePoint.temperature !== undefined ? activePoint.temperature : '…';
    popup.innerHTML = `
        <h3>${activePoint.title}</h3>
        <div class="popup-row">
            <span class="icon">🕒</span>
            <span>${formatLocalTime(activePoint)}</span>
        </div>
        <div class="popup-row temp-badge">
            <span class="icon">🌡️</span>
            <span>${tempDisplay}</span>
        </div>
    `;
    popup.style.display = 'block';
    popup.style.left = `${activeEvent.clientX}px`;
    popup.style.top = `${activeEvent.clientY}px`;
}

// Mise à jour de l'heure en temps réel
setInterval(() => {
    if (activePoint && popup.style.display === 'block') {
        renderPopup();
    }
}, 1000);

/* --- 5. GLOBE 3D --- */
const world = Globe()
    (document.getElementById('globeViz'))
    .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg')
    .backgroundImageUrl('https://unpkg.com/three-globe/example/img/night-sky.png')
    .pointsData(getAllPoints())
    .pointAltitude(0.04)
    .pointColor(() => '#38bdf8')
    .pointRadius(0.7)
    .onPointClick((point, event) => {
        activePoint = point;
        activeEvent = event;
        renderPopup();
        fetchTemperature(point);
    })
    .onGlobeClick(() => {
        activePoint = null;
        popup.style.display = 'none';
    });

world.controls().autoRotate = true;
world.controls().autoRotateSpeed = 0.4;

window.addEventListener('resize', () => {
    world.width(window.innerWidth);
    world.height(window.innerHeight);
});

/* --- 6. AJOUT DE LIEU (GÉOCODAGE) --- */
const locInput = document.getElementById('loc-input');
const addLocBtn = document.getElementById('add-loc-btn');
const statusMsg = document.getElementById('status-msg');

async function handleAddLocation() {
    const query = locInput.value.trim();
    if (!query) return;

    statusMsg.style.color = '#0284c7';
    statusMsg.textContent = 'Recherche en cours…';

    try {
        const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=fr&format=json`;
        const res = await fetch(url);
        const data = await res.json();

        if (!data.results || data.results.length === 0) {
            statusMsg.style.color = '#b91c1c';
            statusMsg.textContent = 'Lieu introuvable.';
            return;
        }

        const place = data.results[0];
        const newPoint = {
            title: place.country ? `${place.name}, ${place.country}` : place.name,
            lat: place.latitude,
            lng: place.longitude,
            timezone: place.timezone
        };

        saveCustomPoint(newPoint);
        world.pointsData(getAllPoints());
        world.pointOfView({ lat: newPoint.lat, lng: newPoint.lng, altitude: 1.6 }, 1200);

        statusMsg.style.color = '#15803d';
        statusMsg.textContent = `Ajouté : ${newPoint.title}`;
        locInput.value = '';
    } catch {
        statusMsg.style.color = '#b91c1c';
        statusMsg.textContent = 'Erreur réseau.';
    }
}

addLocBtn.addEventListener('click', handleAddLocation);
locInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleAddLocation();
});
