// Cây thông duy nhất: cảnh Aurora + đồ trang trí Grand Luxury
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { createExperience } from './experience.js';
import { createLuxury, LUXURY } from './luxury-ornaments.js';
import { MOBILE } from './config.js';

// Giữ màu giống bản Aurora gốc (three r128 không quản lý màu)
THREE.ColorManagement.enabled = false;
const xp = createExperience({ treeSpin: -0.2 });
window.xp = xp;
let composer, bloom, luxury;
// ==========================================
// 1. RESOURCES CONFIG
// ==========================================
const MUSIC_URL = "./audio.mp3";
let bgMusic = new Audio(MUSIC_URL);
bgMusic.loop = true; bgMusic.volume = 1.0;

// Ảnh: ưu tiên 1.png..5.png (cạnh file html); nếu không có thì dùng ảnh trong img/
const LOCAL_IMAGES = ['1.png', '2.png', '3.png', '4.png', '5.png'];
const FALLBACK_IMAGES = ['img/a1.jpg', 'img/a2.jpg', 'img/a3.jpg', 'img/a4.jpg'];

function createCustomTexture(type) {
    const canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const cx = 32, cy = 32;

    const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, 30);

    if (type === 'glow_core') {
        grd.addColorStop(0, '#FFFFFF');
        grd.addColorStop(0.2, '#E0B0FF');
        grd.addColorStop(1, 'rgba(0,0,0,0)');
    } else if (type === 'sparkle') {
        grd.addColorStop(0, '#FFFFFF');
        grd.addColorStop(0.3, '#F8F0FF');
        grd.addColorStop(1, 'rgba(0,0,0,0)');
    } else if (type === 'meteor') {
        grd.addColorStop(0, 'rgba(255, 255, 255, 1)');
        grd.addColorStop(0.5, 'rgba(255, 255, 255, 1)');
        grd.addColorStop(0.7, 'rgba(255, 255, 255, 0.5)');
        grd.addColorStop(1, 'rgba(255, 255, 255, 0)');
    } else if (type === 'star_bg') {
        grd.addColorStop(0, 'rgba(255, 255, 255, 1)');
        grd.addColorStop(1, 'rgba(255, 255, 255, 0)');
    } else {
        grd.addColorStop(0, 'rgba(255,255,255,0.6)');
        grd.addColorStop(1, 'rgba(0,0,0,0)');
    }

    ctx.fillStyle = grd; ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
}

const textures = {
    main: createCustomTexture('glow_core'),
    sub: createCustomTexture('sparkle'),
    dust: createCustomTexture('dust'),
    meteor: createCustomTexture('meteor'),
    star_bg: createCustomTexture('star_bg')
};

// ==========================================
// 2. SYSTEM CONFIG
// ==========================================
const CONFIG = {
    mainCount: 1800,
    subCount: 2200,
    dustCount: 600,
    baseDustCount: 1500,
    snowCount: 900,
    bgStarCount: 900,

    // --- SHOOTING STAR ---
    shootingStarCount: 4,
    shootingStarSpeed: 0.004,
    trailLength: 30,

    treeHeight: 75,
    treeBaseRadius: 25,
    spiralLoops: 4.2,
    treeYOffset: 15,

    galaxyCount: 2500,
    galaxyRadius: 220,
    galaxySpeed: 0.25,
    galaxyY: -20,

    explodeRadius: 65,
    photoOrbitRadius: 25,
};

if (MOBILE) {
    Object.assign(CONFIG, { mainCount: 1100, subCount: 1300, dustCount: 400, baseDustCount: 800, snowCount: 450, galaxyCount: 1400 });
    Object.assign(LUXURY, { ornaments: 500, dust: 350 });
}

// Màn hình dọc thì lùi camera ra để cây, chữ và trái tim không bị cắt mép
const cameraFit = () => Math.min(1.6, Math.max(1, 0.7 / camera.aspect));

// Ảnh quá lớn làm điện thoại hết bộ nhớ đồ hoạ: thu về tối đa 1024px
function shrinkTexture(tex) {
    const img = tex.image, big = Math.max(img.width, img.height);
    if (big <= 1024) return tex;
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * 1024 / big); c.height = Math.round(img.height * 1024 / big);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    tex.dispose();
    return new THREE.CanvasTexture(c);
}

let scene, camera, renderer;
let pixelRatio = Math.min(window.devicePixelRatio, MOBILE ? 1 : 1.25);
let fpsFrames = 0, fpsStart = performance.now();
const tmpScale = new THREE.Vector3(), tmpWorld = new THREE.Vector3();
const headColor = new THREE.Color(0xFFFFFF), tailColorEnd = new THREE.Color(0xFFFDD0), trailColor = new THREE.Color();
let frameStep = 1;
let groupMain, groupSub, groupDust, groupGalaxy, groupBaseDust, groupSnow, groupShootingStars, groupBgStars;
let photoMeshes = [];
let titleMesh, starMesh;
let auroraMesh, auroraUniforms;

let state = 'TREE';          // TREE | SCATTER | FOCUS
let focusTarget = null;
const rotation = { x: 0, y: 0 };
let lastFrame = performance.now();
let shootingStarsFinished = false;
let treeRevealProgress = 0.0;

// ==========================================
// 3. THREE.JS SYSTEM
// ==========================================
function init3D() {
    const container = document.getElementById('canvas-container');
    scene = new THREE.Scene();
    // Sương mù cực nhẹ để không che mất gradient nền
    scene.fog = new THREE.FogExp2(0x00021A, 0.001);

    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2000);
    camera.position.z = 100;
    camera.position.y = 10;

    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(pixelRatio);
    renderer.setClearColor(0x000000);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    container.appendChild(renderer.domElement);

    createAurora();
    groupBgStars = createBackgroundStars();

    groupMain = createParticleSystem('main', CONFIG.mainCount, 2.0);
    groupSub = createParticleSystem('sub', CONFIG.subCount, 1.5);
    groupDust = createParticleSystem('dust', CONFIG.dustCount, 0.8);

    groupBaseDust = createBaseDustSystem();
    groupGalaxy = createGalaxySystem();
    groupSnow = createSnowSystem();

    groupShootingStars = createShootingStarSystem();

    createPhotos();
    createDecorations();

    luxury = createLuxury(scene, renderer);
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.45, 0.4, 0.7);
    composer.addPass(bloom);
    animate();
}

function createAurora() {
    auroraUniforms = { time: { value: 0 } };
    const skyGeo = new THREE.SphereGeometry(800, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
        uniforms: auroraUniforms,
        vertexShader: document.getElementById('vertexShader').textContent,
        fragmentShader: document.getElementById('fragmentShader').textContent,
        side: THREE.BackSide
    });
    auroraMesh = new THREE.Mesh(skyGeo, skyMat);
    scene.add(auroraMesh);
}

function createBackgroundStars() {
    const count = CONFIG.bgStarCount;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        const r = 500 + Math.random() * 400;
        const theta = 2 * Math.PI * Math.random();
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        positions[i * 3 + 2] = r * Math.cos(phi);
        sizes[i] = 1.0 + Math.random() * 2.0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    const mat = new THREE.PointsMaterial({
        size: 1.0, map: textures.star_bg, transparent: true, opacity: 0.8,
        color: 0xFFFFFF, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    return points;
}

function createShootingStarSystem() {
    const count = CONFIG.shootingStarCount;
    const totalParticles = count * CONFIG.trailLength;
    const positions = new Float32Array(totalParticles * 3);
    const sizes = new Float32Array(totalParticles);
    const colors = new Float32Array(totalParticles * 3);
    const headProgress = [];
    for (let i = 0; i < count; i++) {
        positions[i * 3] = 0; positions[i * 3 + 1] = -999; positions[i * 3 + 2] = 0;
        sizes[i] = 7.0;
        headProgress.push(-0.2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.userData = { headProgress: headProgress };
    const mat = new THREE.PointsMaterial({
        size: 1.0, map: textures.meteor, transparent: true, opacity: 1.0,
        vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    return points;
}

function updateShootingStarSystem(time) {
    if (shootingStarsFinished) {
        groupShootingStars.visible = false;
        treeRevealProgress = 1.0;
        return;
    }
    const positions = groupShootingStars.geometry.attributes.position.array;
    const sizes = groupShootingStars.geometry.attributes.size.array;
    const colors = groupShootingStars.geometry.attributes.color.array;
    const headProgress = groupShootingStars.geometry.userData.headProgress;

    const starCount = CONFIG.shootingStarCount;
    const trailLen = CONFIG.trailLength;
    let completedCount = 0;
    let currentMaxProgress = 0;

    for (let s = 0; s < starCount; s++) {
        headProgress[s] += CONFIG.shootingStarSpeed * frameStep;
        let hp = headProgress[s];
        if (hp > currentMaxProgress) currentMaxProgress = hp;
        if (hp >= 1.0) completedCount++;

        for (let t = 0; t < trailLen; t++) {
            const particleIndex = s * trailLen + t;
            const lag = t * 0.0015;
            let p = hp - lag;
            if (p < 0 || p > 1.0) {
                positions[particleIndex * 3 + 1] = -9999;
                continue;
            }
            const h = p * CONFIG.treeHeight;
            const y = h - CONFIG.treeHeight / 2 + CONFIG.treeYOffset;
            const radius = CONFIG.treeBaseRadius * (1 - p);
            const armOffset = s * (Math.PI / 2);
            const densityCurve = Math.pow(p, 0.5);
            const angle = (densityCurve * Math.PI * 2 * CONFIG.spiralLoops) + armOffset;
            let x = Math.cos(angle) * radius;
            let z = Math.sin(angle) * radius;
            const spreadAmount = (t / trailLen) * 3.0;
            x += (Math.random() - 0.5) * spreadAmount;
            z += (Math.random() - 0.5) * spreadAmount;
            const yJitter = y + (Math.random() - 0.5) * spreadAmount;
            positions[particleIndex * 3] = x;
            positions[particleIndex * 3 + 1] = yJitter;
            positions[particleIndex * 3 + 2] = z;
            sizes[particleIndex] = 7.0 * (1 - (t / trailLen) * 0.8);
            const colorRatio = t / trailLen;
            const c = trailColor.copy(headColor).lerp(tailColorEnd, colorRatio);
            const brightness = 1.0 - colorRatio;
            c.multiplyScalar(brightness);
            colors[particleIndex * 3] = c.r;
            colors[particleIndex * 3 + 1] = c.g;
            colors[particleIndex * 3 + 2] = c.b;
        }
    }
    groupShootingStars.geometry.attributes.position.needsUpdate = true;
    groupShootingStars.geometry.attributes.size.needsUpdate = true;
    groupShootingStars.geometry.attributes.color.needsUpdate = true;
    groupShootingStars.rotation.y = -time * 0.2;
    treeRevealProgress = Math.max(0, Math.min(1.0, currentMaxProgress));
    if (currentMaxProgress > 0.9) {
        const fade = (currentMaxProgress - 0.9) / 0.1;
        if (starMesh) starMesh.material.opacity = Math.min(1.0, fade);
    }
    if (completedCount >= starCount) {
        shootingStarsFinished = true;
        if (starMesh) starMesh.material.opacity = 1.0;
        treeRevealProgress = 1.0;
    }
}

function createBaseDustSystem() {
    const count = CONFIG.baseDustCount;
    const positions = []; const sizes = []; const colors = []; const phases = [];
    const bottomHeight = CONFIG.treeHeight / 5;
    const startY = -CONFIG.treeHeight / 2 + CONFIG.treeYOffset;
    const colorBase = new THREE.Color(0xFFFFFF);
    const colorTint = new THREE.Color(0xD8BFD8);
    for (let i = 0; i < count; i++) {
        const h = Math.random() * bottomHeight;
        const y = startY + h;
        const spreadRatio = 1.0 - (h / bottomHeight);
        const radius = (CONFIG.treeBaseRadius * 2.0) * Math.sqrt(Math.random()) * (0.6 + 0.4 * spreadRatio);
        const angle = Math.random() * Math.PI * 2;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        positions.push(x, y, z);
        sizes.push(0.5 + Math.random() * 0.8);
        const color = colorBase.clone().lerp(colorTint, Math.random());
        colors.push(color.r, color.g, color.b);
        phases.push(Math.random() * Math.PI * 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.userData = { phases: phases };
    const mat = new THREE.PointsMaterial({
        size: 1.0, map: textures.sub, transparent: true, opacity: 0.6,
        vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    return points;
}

function createGalaxySystem() {
    const count = CONFIG.galaxyCount;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const initialData = [];
    const centerColor = new THREE.Color(0xFFFFFF);
    const edgeColor = new THREE.Color(0x050015);
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        let distRatio = Math.pow(Math.random(), 3.0);
        const radius = distRatio * CONFIG.galaxyRadius;
        const spreadY = 15 * (1 - distRatio) + 1;
        const x = Math.cos(angle) * radius;
        const y = (Math.random() - 0.5) * spreadY + CONFIG.galaxyY;
        const z = Math.sin(angle) * radius;
        positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z;
        initialData.push({ angle, radius, yBase: y, speedOffset: Math.random() });
        sizes[i] = 2.0;
        const color = centerColor.clone().lerp(edgeColor, distRatio * 1.5);
        if (distRatio < 0.2) color.lerp(new THREE.Color(0x8A2BE2), 0.3);
        colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geo.userData = { initialData: initialData };
    const mat = new THREE.PointsMaterial({
        size: 2.0, map: textures.sub, transparent: true, opacity: 1.0,
        vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    return points;
}

function updateGalaxySystem(time) {
    const positions = groupGalaxy.geometry.attributes.position.array;
    const initialData = groupGalaxy.geometry.userData.initialData;
    const count = positions.length / 3;
    const baseSpeed = CONFIG.galaxySpeed;
    for (let i = 0; i < count; i++) {
        let px = positions[i * 3]; let py = positions[i * 3 + 1]; let pz = positions[i * 3 + 2];
        let data = initialData[i];
        const distSq = px * px + pz * pz;
        const currentDist = Math.sqrt(distSq);
        const moveIn = baseSpeed * (1.0 + data.speedOffset * 0.5);
        const angle = Math.atan2(pz, px);
        const newDist = currentDist - moveIn;
        const rotateSpeed = 0.002 + (15.0 / (newDist + 10)) * 0.02;
        const newAngle = angle + rotateSpeed;
        if (newDist <= 1) {
            const resetAngle = Math.random() * Math.PI * 2;
            const resetRadius = CONFIG.galaxyRadius * (0.8 + Math.random() * 0.2);
            px = Math.cos(resetAngle) * resetRadius; pz = Math.sin(resetAngle) * resetRadius; py = data.yBase;
        } else {
            px = Math.cos(newAngle) * newDist; pz = Math.sin(newAngle) * newDist;
        }
        positions[i * 3] = px; positions[i * 3 + 1] = py; positions[i * 3 + 2] = pz;
    }
    groupGalaxy.geometry.attributes.position.needsUpdate = true;
    groupGalaxy.rotation.y = -time * 0.027;
}

function createFlakeTexture(sixArms) {
    return canvasTexture(64, ctx => {
        if (!sixArms) {
            const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
            g.addColorStop(0, 'rgba(255,255,255,1)');
            g.addColorStop(0.5, 'rgba(255,255,255,0.8)');
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
            return;
        }
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.translate(32, 32);
        for (let i = 0; i < 6; i++) {
            ctx.beginPath();
            ctx.moveTo(0, 0); ctx.lineTo(0, -28);
            ctx.moveTo(0, -16); ctx.lineTo(8, -23);
            ctx.moveTo(0, -16); ctx.lineTo(-8, -23);
            ctx.stroke(); ctx.rotate(Math.PI / 3);
        }
    });
}

function createSnowSystem() {
    const snow = new THREE.Group();
    [[CONFIG.snowCount, 1.4, false], [220, 3.6, true]].forEach(([count, size, arms]) => {
        const positions = new Float32Array(count * 3);
        const speeds = [], drifts = [];
        for (let i = 0; i < count; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 200;
            positions[i * 3 + 1] = Math.random() * 160 - 60;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 160;
            speeds.push(6 + Math.random() * 10);
            drifts.push(Math.random() * Math.PI * 2);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.userData = { speeds, drifts };
        const points = new THREE.Points(geo, new THREE.PointsMaterial({
            size, map: createFlakeTexture(arms), transparent: true, opacity: 0.9, depthWrite: false
        }));
        points.frustumCulled = false;
        snow.add(points);
    });
    scene.add(snow);
    return snow;
}

function updateSnowSystem(time, dt) {
    groupSnow.children.forEach(points => {
        const p = points.geometry.attributes.position.array;
        const { speeds, drifts } = points.geometry.userData;
        for (let i = 0; i < speeds.length; i++) {
            p[i * 3 + 1] -= speeds[i] * dt;
            p[i * 3] += Math.sin(time + drifts[i]) * 2 * dt;
            if (p[i * 3 + 1] < -60) p[i * 3 + 1] = 100;
        }
        points.geometry.attributes.position.needsUpdate = true;
    });
}

function createParticleSystem(type, count, baseSize) {
    const pPositions = []; const pExplodeTargets = []; const pTreeTargets = []; const pHeartTargets = []; const sizes = []; const phases = [];
    const colors = new Float32Array(count * 3);
    const coreColor = new THREE.Color(); const fadeColor = new THREE.Color();

    if (type === 'main') { coreColor.setHex(0x12A83A); fadeColor.setHex(0x022A0C); }
    else if (type === 'sub') { coreColor.setHex(0x6BE06B); fadeColor.setHex(0x0B3D14); }
    else { coreColor.setHex(0x2E8B57); fadeColor.setHex(0x000000); }

    for (let i = 0; i < count; i++) {
        const progress = i / count;
        const h = progress * CONFIG.treeHeight;
        const y = h - CONFIG.treeHeight / 2 + CONFIG.treeYOffset;
        let radius = CONFIG.treeBaseRadius * (1 - progress);
        const armIndex = i % 4;
        const armOffset = armIndex * (Math.PI / 2);
        const densityCurve = Math.pow(progress, 0.5);
        const angle = (densityCurve * Math.PI * 2 * CONFIG.spiralLoops) + armOffset;

        const isScatter = Math.random() < 0.25;
        let currentSpread;
        if (isScatter) {
            const flareFactor = Math.pow(1.0 - progress, 3.0);
            const maxSpread = 60.0;
            currentSpread = 2.0 + (Math.random() * maxSpread) * flareFactor;
        } else {
            currentSpread = 0.4 + Math.random() * 0.4;
        }

        const x = Math.cos(angle) * radius + (Math.random() - 0.5) * currentSpread;
        const z = Math.sin(angle) * radius + (Math.random() - 0.5) * currentSpread;
        const yFinal = y + (Math.random() - 0.5) * (0.5 + (isScatter ? 3.0 : 0.5));

        pTreeTargets.push(x, yFinal, z);

        const sizeMult = isScatter ? 0.8 : 1.0;
        const distRatio = Math.pow(Math.random(), 3.5);
        const particleSize = baseSize * (0.1 + 0.9 * (1.0 - distRatio)) * sizeMult;
        sizes.push(particleSize);

        const finalColor = coreColor.clone().lerp(fadeColor, distRatio * 1.2);
        colors[i * 3] = finalColor.r; colors[i * 3 + 1] = finalColor.g; colors[i * 3 + 2] = finalColor.b;

        // --- [PHẦN ĐÃ SỬA]: PHÂN TÁN ĐỀU XUNG QUANH ---
        // Tạo một hộp không gian rộng 600x600x600 để hạt bay lung tung
        const spreadRange = 600;
        const exX = (Math.random() - 0.5) * spreadRange;
        const exY = (Math.random() - 0.5) * spreadRange;
        // Z rộng hơn để tạo chiều sâu (bay cả ra sau camera)
        const exZ = (Math.random() - 0.5) * spreadRange;

        pExplodeTargets.push(exX, exY, exZ);
        // ----------------------------------------------

        const tHeart = Math.random() * Math.PI * 2;
        let hx = 16 * Math.pow(Math.sin(tHeart), 3);
        let hy = 13 * Math.cos(tHeart) - 5 * Math.cos(2 * tHeart) - 2 * Math.cos(3 * tHeart) - Math.cos(4 * tHeart);
        const scaleIn = Math.pow(Math.random(), 0.5);
        hx *= scaleIn; hy *= scaleIn; let hz = (Math.random() - 0.5) * 6 * scaleIn;
        pHeartTargets.push(hx * 2.0, hy * 2.0 + 5, hz * 2.0);

        pPositions.push(pTreeTargets[i * 3], pTreeTargets[i * 3 + 1], pTreeTargets[i * 3 + 2]);
        phases.push(Math.random() * Math.PI * 2);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pPositions, 3));
    geo.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    geo.userData = { tree: pTreeTargets, explode: pExplodeTargets, heart: pHeartTargets, phases: phases, baseColor: coreColor, baseSize: baseSize, colorsOriginal: colors.slice() };
    const mat = new THREE.PointsMaterial({ size: baseSize, map: textures.sub, transparent: true, opacity: 1.0, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    return points;
}

function createPhotos() {
    const loader = new THREE.TextureLoader();
    const load = (src) => new Promise(done => loader.load(src, tex => done(shrinkTexture(tex)), undefined, () => {
        console.warn('Không load được ảnh:', src); done(null);
    }));
    Promise.all(LOCAL_IMAGES.map(load)).then(async list => {
        list.forEach((tex, i) => { if (tex) tex.number = i + 1; });
        let found = list.filter(Boolean);
        if (!found.length) {
            const spare = await Promise.all(FALLBACK_IMAGES.map(load));
            spare.forEach((tex, i) => { if (tex) tex.number = i + 1; });
            found = spare.filter(Boolean);
        }
        if (!found.length) found = [canvasTexture(256, ctx => {
            ctx.fillStyle = '#2a1650'; ctx.fillRect(0, 0, 256, 256);
            ctx.fillStyle = '#fff'; ctx.font = '26px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('Thiếu ảnh', 128, 136);
        })];
        found.forEach((tex, i) => addPhoto(tex, i, found.length));
    });
}

function addPhoto(texture, i, total) {
    const size = texture.image, long = Math.max(size.width, size.height) || 1;
    const w = 8 * (size.width || long) / long, h = 8 * (size.height || long) / long;
    const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
    const border = new THREE.Mesh(
        new THREE.BoxGeometry(w + 1.2, h + 1.2, 0.35),
        new THREE.MeshStandardMaterial({ color: 0xffd966, metalness: 1.0, roughness: 0.1 }));
    border.position.z = -0.25;
    mesh.add(border);

    // Vị trí treo trên cây
    const p = 0.08 + 0.7 * (i + 0.5) / total;
    const r = CONFIG.treeBaseRadius * (1 - p) + 3;
    const a = i * 2.4;
    const tree = new THREE.Vector3(
        Math.cos(a) * r,
        p * CONFIG.treeHeight - CONFIG.treeHeight / 2 + CONFIG.treeYOffset,
        Math.sin(a) * r);

    // Vị trí khi bung ra
    const sr = 22 + Math.random() * 20;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const scatter = new THREE.Vector3(
        sr * Math.sin(phi) * Math.cos(theta),
        sr * Math.cos(phi) * 0.7 + 10,
        sr * Math.sin(phi) * Math.sin(theta));

    const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.3);
    mesh.userData = { tree, scatter, spin, level: p, number: texture.number, w, h };
    mesh.position.copy(tree);
    mesh.scale.set(0, 0, 0);
    scene.add(mesh);
    photoMeshes.push(mesh);
}

function updatePhotos(dt) {
    const gallery = xp.galleryAngle;
    photoMeshes.forEach(m => {
        const d = m.userData;
        const focused = state === 'FOCUS' && m === focusTarget;
        let scale;
        if (focused) {
            tmpWorld.set(0, 10, camera.position.z - 40);
            // Vừa khít màn hình cả khi cầm dọc lẫn ngang
            const viewH = 2 * 40 * Math.tan(camera.fov * Math.PI / 360);
            scale = Math.min(viewH * camera.aspect * 0.85 / (d.w + 1.2), viewH * 0.72 / (d.h + 1.2));
        } else if (state === 'TREE') {
            tmpWorld.copy(d.tree).applyEuler(groupMain.rotation);
            scale = d.level <= treeRevealProgress ? 0.7 : 0;
        } else {
            tmpWorld.copy(d.scatter).applyAxisAngle(UP, gallery).applyEuler(groupMain.rotation);
            scale = state === 'SCATTER' ? 1.4 : 0.6;
        }
        [m.children[0], m].forEach((part, i) => {
            part.renderOrder = focused ? 10 + i : 0;
            part.material.depthTest = !focused;
            part.material.transparent = focused;   // vẽ sau các hạt trong suốt
        });
        m.position.lerp(tmpWorld, Math.min(1, (focused ? 5 : 2) * dt));
        m.scale.lerp(tmpScale.set(scale, scale, scale), Math.min(1, 4 * dt));

        if (state === 'SCATTER') {
            m.rotation.x += d.spin.x * dt;
            m.rotation.y += d.spin.y * dt;
            m.rotation.z += d.spin.z * dt;
        } else {
            m.lookAt(camera.position);
        }
    });
}

function frontPhotoIndex() {
    let best = -1, z = -Infinity;
    photoMeshes.forEach((m, i) => { if (m.position.z > z) { z = m.position.z; best = i; } });
    return best;
}

// ====== TRANG TRÍ: bóng đèn, quả châu, kẹo gậy, hộp quà ======
const ornamentSets = [];
const gifts = [];

function canvasTexture(size, draw) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'));
    return new THREE.CanvasTexture(c);
}

function scatterPoint() {
    const r = 25 + Math.random() * 45;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    return new THREE.Vector3(r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi) * 0.7 + 10, r * Math.sin(phi) * Math.sin(theta));
}

function treePoint(p, angle, extra) {
    const r = CONFIG.treeBaseRadius * (1 - p) + extra;
    return new THREE.Vector3(Math.cos(angle) * r,
        p * CONFIG.treeHeight - CONFIG.treeHeight / 2 + CONFIG.treeYOffset,
        Math.sin(angle) * r);
}

function addOrnaments(count, size, texture, blending, phase, place) {
    const tree = [], scatter = [];
    for (let i = 0; i < count; i++) {
        const a = place(i), b = scatterPoint();
        tree.push(a.x, a.y, a.z); scatter.push(b.x, b.y, b.z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tree), 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({
        size, map: texture, transparent: true, depthWrite: false, blending, opacity: 0
    }));
    points.frustumCulled = false;
    scene.add(points);
    ornamentSets.push({ points, tree, scatter, phase });
}

const bulbTexture = color => canvasTexture(64, ctx => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
    g.addColorStop(0, '#fff'); g.addColorStop(0.2, color);
    g.addColorStop(0.5, color + '88'); g.addColorStop(1, color + '00');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
});

const baubleTexture = (light, dark) => canvasTexture(64, ctx => {
    const g = ctx.createRadialGradient(24, 26, 2, 32, 34, 27);
    g.addColorStop(0, '#fff'); g.addColorStop(0.25, light); g.addColorStop(1, dark);
    ctx.fillStyle = '#e8c35a'; ctx.fillRect(27, 2, 10, 9);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(32, 35, 26, 0, Math.PI * 2); ctx.fill();
});

const caneTexture = () => canvasTexture(64, ctx => {
    const path = () => { ctx.beginPath(); ctx.moveTo(24, 58); ctx.lineTo(24, 20);
        ctx.arc(36, 20, 12, Math.PI, 0); ctx.lineTo(48, 26); };
    ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.strokeStyle = '#fff'; path(); ctx.stroke();
    ctx.lineCap = 'butt'; ctx.setLineDash([7, 8]);
    ctx.strokeStyle = '#d8132a'; path(); ctx.stroke();
});

function createGift(size, color, ribbon) {
    const gift = new THREE.Group();
    // Tô mỗi mặt một độ sáng để có khối mà không cần đèn (nhẹ máy)
    const faces = [0.8, 0.6, 1, 0.4, 0.9, 0.55].map(k =>
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) }));
    gift.add(new THREE.Mesh(new THREE.BoxGeometry(size, size, size), faces));
    const band = new THREE.MeshBasicMaterial({ color: ribbon });
    gift.add(new THREE.Mesh(new THREE.BoxGeometry(size * 1.04, size * 1.04, size * 0.18), band));
    gift.add(new THREE.Mesh(new THREE.BoxGeometry(size * 0.18, size * 1.04, size * 1.04), band));
    [-1, 1].forEach(side => {
        const bow = new THREE.Mesh(new THREE.TorusGeometry(size * 0.17, size * 0.05, 6, 12), band);
        bow.position.set(side * size * 0.15, size * 0.65, 0);
        bow.rotation.z = side * -0.5;
        gift.add(bow);
    });
    return gift;
}

function createOrnaments() {
    const normal = THREE.NormalBlending, glow = THREE.AdditiveBlending;
    // Dây đèn xoắn quanh cây, 4 màu nhấp nháy lệch pha
    ['#ff3030', '#ffd23f', '#35a7ff', '#ff66cc'].forEach((color, c) => {
        addOrnaments(40, 4, bulbTexture(color), glow, c * Math.PI / 2, i => {
            const p = (i * 4 + c) / 160 * 0.95;
            return treePoint(p, p * Math.PI * 12, 1.5);
        });
    });
    [['#ff5a5a', '#7a0010'], ['#ffd76a', '#8a5a00'], ['#d8e2ff', '#56608a']].forEach(([light, dark], c) => {
        addOrnaments(22, 3.6, baubleTexture(light, dark), normal, null, i =>
            treePoint(0.04 + 0.82 * (i + c / 3) / 22, i * 2.4 + c * 2.1, 0.8));
    });
    addOrnaments(16, 5, caneTexture(), normal, null, i =>
        treePoint(0.08 + 0.7 * i / 16, i * 3.9 + 1, 1.8));

    const colors = [[0xd8132a, 0xffd700], [0x1565c0, 0xffffff], [0xf2b705, 0xb00020], [0x7b1fa2, 0xffe082], [0xf5f5f5, 0xd8132a]];
    const floor = -CONFIG.treeHeight / 2 + CONFIG.treeYOffset;
    for (let i = 0; i < 18; i++) {
        const size = 3 + Math.random() * 3;
        const gift = createGift(size, ...colors[i % colors.length]);
        const a = i / 18 * Math.PI * 2;
        const r = CONFIG.treeBaseRadius * (i % 2 ? 0.75 : 1.2);
        const tree = new THREE.Vector3(Math.cos(a) * r, floor + size / 2, Math.sin(a) * r);
        gift.userData = { tree, scatter: scatterPoint(), yaw: a };
        gift.position.copy(tree);
        gift.visible = false;
        scene.add(gift);
        gifts.push(gift);
    }
}

const tmp = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function updateOrnaments(time, dt) {
    const isTree = state === 'TREE';
    const k = Math.min(1, 2.5 * dt);
    const shown = Math.min(1, Math.max(0, treeRevealProgress * 2 - 0.8));
    ornamentSets.forEach(set => {
        const attr = set.points.geometry.attributes.position;
        const p = attr.array, target = isTree ? set.tree : set.scatter;
        for (let i = 0; i < p.length; i++) p[i] += (target[i] - p[i]) * k;
        attr.needsUpdate = true;
        set.points.rotation.copy(groupMain.rotation);
        const blink = set.phase === null ? 1 : 0.65 + 0.35 * Math.sin(time * 4 + set.phase);
        set.points.material.opacity = shown * blink;
    });
    gifts.forEach(g => {
        const d = g.userData;
        g.visible = treeRevealProgress > 0.1;
        tmp.copy(isTree ? d.tree : d.scatter).applyEuler(groupMain.rotation);
        g.position.lerp(tmp, k);
        if (isTree) g.rotation.set(0, groupMain.rotation.y + d.yaw, 0);
        else { g.rotation.x += 0.4 * dt; g.rotation.y += 0.6 * dt; }
    });
}

function createDecorations() {
    createOrnaments();
    // 1. Tạo Ngôi sao trên đỉnh (Giữ nguyên)
    const starCanvas = document.createElement('canvas');
    starCanvas.width = 128; starCanvas.height = 128;
    const sCtx = starCanvas.getContext('2d');
    const cx = 64, cy = 64;
    const grd = sCtx.createRadialGradient(cx, cy, 0, cx, cy, 60);

    grd.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grd.addColorStop(0.15, 'rgba(255, 255, 255, 0.9)');
    grd.addColorStop(0.4, 'rgba(255, 215, 80, 0.6)');
    grd.addColorStop(0.8, 'rgba(255, 170, 0, 0.1)');
    grd.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.fillStyle = grd; sCtx.fillRect(0, 0, 128, 128);
    const starTex = new THREE.CanvasTexture(starCanvas);
    const starMat = new THREE.MeshBasicMaterial({
        map: starTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        opacity: 0
    });
    starMesh = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), starMat);
    starMesh.position.set(0, CONFIG.treeHeight / 2 + CONFIG.treeYOffset + 2, 0);
    scene.add(starMesh);

    // 2. Tạo chữ MERRY CHRISTMAS (Cập nhật Font mới)
    const titleCanvas = document.createElement('canvas');
    titleCanvas.width = 1224; titleCanvas.height = 256;
    const ctx = titleCanvas.getContext('2d');

    // CŨ: ctx.font = '100 80px "Segoe UI Light", sans-serif';
    // MỚI: Sử dụng font Great Vibes, tăng cỡ chữ lên 120px cho đẹp
    ctx.font = '120px "Great Vibes", cursive';

    ctx.fillStyle = '#ff0000'; ctx.textAlign = 'center';
    ctx.shadowColor = "#FFFFFF"; ctx.shadowBlur = 30;
    ctx.fillText("Merry Christmas", 612, 160);
    // -----------------------------

    const titleTex = new THREE.CanvasTexture(titleCanvas);
    // Sử dụng tỷ lệ khung hình đúng để chữ không bị méo
    const titleAspectRatio = titleCanvas.width / titleCanvas.height; // 1024 / 256 = 4
    const titleHeight = 15;
    const titleWidth = titleHeight * titleAspectRatio; // 60

    const titleMat = new THREE.MeshBasicMaterial({ map: titleTex, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    titleMesh = new THREE.Mesh(new THREE.PlaneGeometry(titleWidth, titleHeight), titleMat);
    // Đặt vị trí cao hơn một chút
    titleMesh.position.set(0, CONFIG.treeHeight + CONFIG.treeYOffset - 10, 0);
    scene.add(titleMesh);

}

function updateParticleGroup(group, targetState, speed, time) {
    const positions = group.geometry.attributes.position.array;
    const sizes = group.geometry.attributes.size.array;
    const colors = group.geometry.attributes.color.array;
    const originColors = group.geometry.userData.colorsOriginal;
    const phases = group.geometry.userData.phases;
    const baseSize = group.geometry.userData.baseSize;
    const targets = group.geometry.userData[targetState === 'TREE' ? 'tree' : 'explode'];

    for (let i = 0; i < positions.length; i++) {
        positions[i] += (targets[i] - positions[i]) * speed;
    }
    group.geometry.attributes.position.needsUpdate = true;

    const count = positions.length / 3;
    if (targetState === 'TREE') {
        group.rotation.set(0, rotation.y, 0);

        const bottomY = -CONFIG.treeHeight / 2 + CONFIG.treeYOffset;
        const totalH = CONFIG.treeHeight;

        for (let i = 0; i < count; i++) {
            const y = positions[i * 3 + 1];
            const normalizedY = (y - bottomY) / totalH;

            if (normalizedY <= treeRevealProgress + 0.05) {
                const twinkle = Math.sin(time * 3 + phases[i] * 5);
                let r = originColors[i * 3]; let g = originColors[i * 3 + 1]; let b = originColors[i * 3 + 2];
                const brightness = 0.8 + 0.3 * twinkle;
                colors[i * 3] = r * brightness; colors[i * 3 + 1] = g * brightness; colors[i * 3 + 2] = b * brightness;
                if (sizes[i] < baseSize) sizes[i] += 0.1;
            } else {
                colors[i * 3] = 0; colors[i * 3 + 1] = 0; colors[i * 3 + 2] = 0;
                sizes[i] = 0;
            }
        }
        group.geometry.attributes.color.needsUpdate = true;
        group.geometry.attributes.size.needsUpdate = true;

    } else {
        group.rotation.set(rotation.x, rotation.y, 0);
        for (let i = 0; i < count; i++) {
            sizes[i] = baseSize;
            colors[i * 3] = group.geometry.userData.baseColor.r;
            colors[i * 3 + 1] = group.geometry.userData.baseColor.g;
            colors[i * 3 + 2] = group.geometry.userData.baseColor.b;
        }
        group.geometry.attributes.size.needsUpdate = true;
        group.geometry.attributes.color.needsUpdate = true;
    }
}

function updateBaseDust(time) {
    const positions = groupBaseDust.geometry.attributes.position.array;
    const sizes = groupBaseDust.geometry.attributes.size.array;
    const count = positions.length / 3;

    groupBaseDust.rotation.y = -time * 0.2;

    const isVisible = treeRevealProgress > 0.05;

    for (let i = 0; i < count; i++) {
        if (isVisible) {
            if (sizes[i] < 1.0) sizes[i] = 1.0;
        } else {
            sizes[i] = 0;
        }
    }
    groupBaseDust.geometry.attributes.size.needsUpdate = true;
}

// Tự hạ độ phân giải nếu máy chạy dưới ~40 khung hình/giây
function autoQuality(now) {
    fpsFrames++;
    if (now - fpsStart < 2000) return;
    const fps = fpsFrames * 1000 / (now - fpsStart);
    fpsFrames = 0; fpsStart = now;
    if (fps < 40 && pixelRatio > 0.6) {
        pixelRatio = Math.max(0.6, pixelRatio - 0.2);
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(window.innerWidth, window.innerHeight);
        composer.setPixelRatio(pixelRatio);
        composer.setSize(window.innerWidth, window.innerHeight);
    }
}

function animate() {
    requestAnimationFrame(animate);
    const time = Date.now() * 0.001;
    const now = performance.now();
    const dt = Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    frameStep = dt * 60;
    const speed = 1 - Math.pow(0.94, frameStep);
    autoQuality(now);

    xp.update(dt);
    state = xp.sceneMode;
    rotation.x = xp.rotation.x; rotation.y = xp.rotation.y;
    camera.position.z = 100 * cameraFit() / xp.zoom;
    focusTarget = state === 'FOCUS' && photoMeshes.length ? photoMeshes[xp.selectedIndex % photoMeshes.length] : null;
    const isTree = state === 'TREE';
    // Khi xem ảnh: làm mờ các hạt xung quanh
    [groupMain, groupSub, groupDust].forEach(g => {
        g.material.opacity += ((state === 'FOCUS' ? 0.3 : 1) - g.material.opacity) * Math.min(1, 4 * dt);
    });

    if (auroraUniforms) auroraUniforms.time.value = time;
    updateShootingStarSystem(time);

    [groupMain, groupSub, groupDust].forEach(g => updateParticleGroup(g, state, speed, time));
    updateGalaxySystem(time);
    updateSnowSystem(time, dt);
    updateBaseDust(time);
    updatePhotos(dt);
    updateOrnaments(time, dt);
    luxury.update(dt, time, state, rotation, treeRevealProgress);
    // Tắt phát quang khi xem ảnh để ảnh không bị cháy sáng
    bloom.strength += ((state === 'FOCUS' ? 0 : 0.45) - bloom.strength) * Math.min(1, 6 * dt);

    titleMesh.visible = isTree && treeRevealProgress > 0.8 && xp.mode !== 'HEART';
    titleMesh.position.y = 50 + CONFIG.treeYOffset * 0.5 + Math.sin(time) * 2;
    starMesh.visible = isTree;
    const sScale = 1.0 + Math.sin(time * 2) * 0.1;
    starMesh.scale.set(sScale, sScale, 1);
    groupBaseDust.visible = isTree;
    groupShootingStars.visible = isTree && !shootingStarsFinished;

    composer.render();
}

let started = false;
function startSystem() {
    if (started) return;
    started = true;
    document.getElementById('ui-layer').style.display = 'none';
    bgMusic.play().catch(() => console.warn('Không phát được nhạc (thiếu audio.mp3?)'));
    init3D();
    xp.attach({
        THREE, scene, element: renderer.domElement,
        photoCount: () => photoMeshes.length, frontPhotoIndex,
        photoIndex: n => photoMeshes.findIndex(m => m.userData.number === n),
        effects: { height: CONFIG.treeHeight, centerY: CONFIG.treeYOffset, lightIntensity: 4000 }
    });
    xp.startCamera();
}
document.getElementById('btnStart').addEventListener('click', startSystem);

window.addEventListener('resize', () => {
    if (camera) { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); composer.setSize(window.innerWidth, window.innerHeight); }
});
