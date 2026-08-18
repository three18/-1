// ============ ИНИЦИАЛИЗАЦИЯ КАРТЫ ============
const defaultCoords = [55.7558, 37.6173];
const map = L.map('map').setView(defaultCoords, 11);

// Слои карты
const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors'
});
const satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    attribution: '© Esri'
});
const topo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenTopoMap'
});

osm.addTo(map);
L.control.layers({
    "🗺️ Схема": osm,
    "🛰️ Спутник": satellite,
    "⛰️ Рельеф": topo
}).addTo(map);

// ============ ХРАНИЛИЩЕ МАРКЕРОВ ============
// Все маркеры хранятся тут: { id, marker, data }
let allMarkers = [];
let nextId = 1;

// ============ СОЗДАНИЕ ИКОНКИ ============
function createIcon(emoji) {
    return L.divIcon({
        html: `<div class="custom-icon">${emoji || '📍'}</div>`,
        className: '',
        iconSize: [32, 32],
        iconAnchor: [16, 32],
        popupAnchor: [0, -32]
    });
}

// ============ ДОБАВЛЕНИЕ МАРКЕРА ============
function addMarkerToMap(place) {
    const id = nextId++;
    const icon = createIcon(place.type || '📍');
    
    const popupHTML = `
        <div class="popup-content">
            <h3>${place.type || '📍'} ${place.name}</h3>
            ${place.photo ? `<img src="${place.photo}" alt="${place.name}">` : ''}
            <p>${place.description || 'Нет описания'}</p>
            <div class="popup-coords">📍 ${place.coords[0].toFixed(4)}, ${place.coords[1].toFixed(4)}</div>
            <button class="btn-delete" onclick="deletePlace(${id})">🗑️ Удалить место</button>
        </div>
    `;
    
    const marker = L.marker(place.coords, { icon })
        .addTo(map)
        .bindPopup(popupHTML);
    
    allMarkers.push({ id, marker, data: place });
    return id;
}

// ============ УДАЛЕНИЕ МЕСТА ============
function deletePlace(id) {
    if (!confirm('Удалить это место?')) return;
    
    // Удаляем из карты
    const index = allMarkers.findIndex(m => m.id === id);
    if (index !== -1) {
        map.removeLayer(allMarkers[index].marker);
        allMarkers.splice(index, 1);
    }
    
    // Удаляем из localStorage
    const localPlaces = JSON.parse(localStorage.getItem('userPlaces') || '[]');
    const filtered = localPlaces.filter(p => p._id !== id);
    localStorage.setItem('userPlaces', JSON.stringify(filtered));
    
    map.closePopup();
    showMessage('Место удалено 🗑️', 'success');
}

// ============ ЗАГРУЗКА ДАННЫХ ============
async function loadPlaces() {
    // Из JSON файла
    try {
        const response = await fetch('places.json');
        if (response.ok) {
            const data = await response.json();
            (data.places || []).forEach(place => addMarkerToMap(place));
        }
    } catch (e) {
        console.warn('places.json не загружен');
    }
    
    // Из localStorage (с восстановлением ID)
    const localPlaces = JSON.parse(localStorage.getItem('userPlaces') || '[]');
    localPlaces.forEach(place => {
        const id = addMarkerToMap(place);
        place._id = id;
    });
    // Пересохраняем с актуальными ID
    localStorage.setItem('userPlaces', JSON.stringify(localPlaces));
}

// ============ ФОРМА ДОБАВЛЕНИЯ ============
const form = document.getElementById('add-place-form');
const messageDiv = document.getElementById('message');

form.addEventListener('submit', function(e) {
    e.preventDefault();
    
    const name = document.getElementById('place-name').value.trim();
    const type = document.getElementById('place-type').value;
    const coordsRaw = document.getElementById('place-coords').value.trim();
    const photo = document.getElementById('place-photo').value.trim();
    const description = document.getElementById('place-desc').value.trim();
    
    const coordsArray = coordsRaw.split(',').map(c => parseFloat(c.trim()));
    if (coordsArray.length !== 2 || isNaN(coordsArray[0]) || isNaN(coordsArray[1])) {
        showMessage('Ошибка: координаты в формате 55.75, 37.61', 'error');
        return;
    }
    
    const newPlace = { name, type, coords: coordsArray, photo, description };
    const id = addMarkerToMap(newPlace);
    newPlace._id = id;
    
    // Сохраняем в localStorage
    const localPlaces = JSON.parse(localStorage.getItem('userPlaces') || '[]');
    localPlaces.push(newPlace);
    localStorage.setItem('userPlaces', JSON.stringify(localPlaces));
    
    map.setView(newPlace.coords, 14);
    form.reset();
    showMessage('Место добавлено! ✅', 'success');
});

function showMessage(text, type) {
    messageDiv.textContent = text;
    messageDiv.className = `message ${type}`;
    setTimeout(() => { messageDiv.className = 'message'; }, 4000);
}

// ============ ПОИСК ============
document.getElementById('search-input').addEventListener('input', function(e) {
    const query = e.target.value.toLowerCase().trim();
    allMarkers.forEach(({ marker, data }) => {
        const matches = !query || data.name.toLowerCase().includes(query);
        if (matches) {
            marker.addTo(map);
        } else {
            map.removeLayer(marker);
        }
    });
});

// ============ ЭКСПОРТ В JSON ============
document.getElementById('btn-export').addEventListener('click', function() {
    const places = allMarkers.map(m => ({
        name: m.data.name,
        type: m.data.type,
        coords: m.data.coords,
        photo: m.data.photo,
        description: m.data.description
    }));
    
    const blob = new Blob([JSON.stringify({ places }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-places-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    
    showMessage(`Экспортировано мест: ${places.length} 📥`, 'success');
});

// ============ ИМПОРТ ИЗ ФАЙЛА ============
document.getElementById('import-file').addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(event) {
        try {
            const data = JSON.parse(event.target.result);
            const places = data.places || [];
            let count = 0;
            
            places.forEach(place => {
                if (place.name && place.coords && place.coords.length === 2) {
                    const id = addMarkerToMap(place);
                    place._id = id;
                    
                    const localPlaces = JSON.parse(localStorage.getItem('userPlaces') || '[]');
                    localPlaces.push(place);
                    localStorage.setItem('userPlaces', JSON.stringify(localPlaces));
                    count++;
                }
            });
            
            showMessage(`Импортировано мест: ${count} 📤`, 'success');
        } catch (err) {
            showMessage('Ошибка: неверный формат файла', 'error');
        }
    };
    reader.readAsText(file);
    e.target.value = ''; // сброс для повторной загрузки того же файла
});

// ============ ЛИНЕЙКА (ИЗМЕРЕНИЕ РАССТОЯНИЙ) ============
let rulerMode = false;
let rulerPoints = [];
let rulerLine = null;
let rulerMarkers = [];
let rulerInfo = null;

// Создаём блок с информацией о расстоянии
rulerInfo = document.createElement('div');
rulerInfo.className = 'ruler-info';
document.body.appendChild(rulerInfo);

const btnRuler = document.getElementById('btn-ruler');
btnRuler.addEventListener('click', function() {
    rulerMode = !rulerMode;
    btnRuler.classList.toggle('active', rulerMode);
    
    if (rulerMode) {
        rulerInfo.classList.add('active');
        rulerInfo.textContent = '📏 Кликните на первую точку на карте';
        map.getContainer().style.cursor = 'crosshair';
    } else {
        clearRuler();
    }
});

map.on('click', function(e) {
    if (!rulerMode) return;
    
    rulerPoints.push(e.latlng);
    const m = L.circleMarker(e.latlng, {
        radius: 6, color: '#f44336', fillColor: '#f44336', fillOpacity: 1
    }).addTo(map);
    rulerMarkers.push(m);
    
    if (rulerPoints.length === 1) {
        rulerInfo.textContent = '📏 Кликните на вторую точку';
    } else if (rulerPoints.length === 2) {
        // Рисуем линию
        rulerLine = L.polyline(rulerPoints, { color: '#f44336', weight: 3, dashArray: '5,10' }).addTo(map);
        
        // Считаем расстояние (формула Haversine)
        const distance = getDistance(rulerPoints[0], rulerPoints[1]);
        let text;
        if (distance < 1000) {
            text = `📏 Расстояние: ${distance.toFixed(0)} м`;
        } else {
            text = `📏 Расстояние: ${(distance/1000).toFixed(2)} км`;
        }
        rulerInfo.textContent = text + ' (клик — сброс)';
        
        // Третий клик — сброс
        rulerPoints = [];
        setTimeout(() => {
            const resetHandler = function() {
                clearRuler();
                map.off('click', resetHandler);
            };
            if (rulerMode) map.once('click', resetHandler);
        }, 100);
    }
});

function clearRuler() {
    rulerMode = false;
    btnRuler.classList.remove('active');
    rulerInfo.classList.remove('active');
    rulerInfo.textContent = '';
    map.getContainer().style.cursor = '';
    
    rulerMarkers.forEach(m => map.removeLayer(m));
    if (rulerLine) map.removeLayer(rulerLine);
    
    rulerPoints = [];
    rulerMarkers = [];
    rulerLine = null;
}

// Формула Haversine для расчёта расстояния между двумя точками
function getDistance(p1, p2) {
    const R = 6371000; // радиус Земли в метрах
    const toRad = deg => deg * Math.PI / 180;
    const dLat = toRad(p2.lat - p1.lat);
    const dLng = toRad(p2.lng - p1.lng);
    const a = Math.sin(dLat/2)**2 + 
              Math.cos(toRad(p1.lat)) * Math.cos(toRad(p2.lat)) * 
              Math.sin(dLng/2)**2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

// ============ СТАРТ ============

// Регистрация Service Worker для PWA
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js')
            .then(() => console.log('Service Worker зарегистрирован'))
            .catch(err => console.log('Ошибка SW:', err));
    });
}

loadPlaces();