import '@fontsource/mitr/latin-400.css';
import '@fontsource/mitr/latin-600.css';
import '@fontsource/mitr/thai-400.css';
import '@fontsource/mitr/thai-600.css';
import './style.css';
import { CONFIG } from './config';
import { PoseDetector } from './detect/detector';
import { blockCrossOriginFetch } from './detect/networkGuard';
import { Game } from './game';
import { GameAudio } from './io/audio';
import { Camera, cameraErrorMessage } from './io/camera';
import { enterLandscape, exitFullscreen, keepAwake } from './io/device';
import { Gun } from './ui/gun';
import { Hud } from './ui/hud';

blockCrossOriginFetch();

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const home = $('home');
const stage = $('game');
const agree = $<HTMLInputElement>('agree');
const startButton = $<HTMLButtonElement>('start');
const homeStatus = $('home-status');
const notice = $('notice');
const ammoBox = $('ammo');
const reloadButton = $('reload');
const debugButton = $('debug');

const audio = new GameAudio();
const camera = new Camera($<HTMLVideoElement>('video'));
const detector = new PoseDetector();
const hud = new Hud($<HTMLCanvasElement>('hud'));
const gun = new Gun($('gun'), $('scene'));
const portrait = matchMedia('(orientation: portrait)');

let playing = false;

const game = new Game(camera, detector, audio, hud, {
  muzzle: () => gun.muzzle(),
  onFire: () => gun.kick(),
  onAmmo(ammo, reload) {
    const max = CONFIG.weapon.magazine;
    $('ammo-now').textContent = String(ammo);
    ammoBox.classList.toggle('empty', ammo === 0 && reload === null);
    ammoBox.classList.toggle('low', ammo > 0 && ammo <= 5);
    reloadButton.style.setProperty('--reload', `${reload ?? 0}turn`);
    gun.level(reload === null ? ammo / max : Math.max(ammo / max, reload));
  },
  onDebug: renderDebug,
});

function renderDebug(text: string): void {
  $('debug-text').textContent = text;
  $('debug-shot').textContent = `นัดล่าสุด: ${game.lastShotText}`;
}

$('ammo-max').textContent = `/${CONFIG.weapon.magazine}`;

/* ตัวตรวจจับ: เริ่มโหลดตั้งแต่หน้าแรก */

function setNotice(text: string): void {
  notice.textContent = text;
  notice.hidden = text === '';
}

function setHomeStatus(text: string, error = false): void {
  homeStatus.textContent = text;
  homeStatus.classList.toggle('error', error);
}

detector.onChange = () => {
  game.detectorChanged();
  const { status } = detector;
  setNotice(
    status === 'loading'
      ? 'กำลังโหลดตัวตรวจจับคน'
      : status === 'failed'
        ? 'โหลดตัวตรวจจับไม่สำเร็จ แตะที่นี่เพื่อลองใหม่'
        : '',
  );
};
notice.addEventListener('click', () => {
  if (detector.status === 'failed') void detector.start();
});
void detector.start();

/* หน้าแรก */

const syncStart = () => {
  startButton.disabled = !agree.checked;
};
agree.addEventListener('change', syncStart);
syncStart();

startButton.addEventListener('click', async () => {
  startButton.disabled = true;
  setHomeStatus('กำลังเปิดกล้อง');
  // เสียงและเต็มจอต้องเริ่มภายในการแตะครั้งนี้ ก่อน await ตัวแรก
  audio.unlock();
  void enterLandscape();
  try {
    if (!(await camera.start())) return;
    showGame();
    setHomeStatus('');
  } catch (e) {
    camera.stop();
    exitFullscreen();
    setHomeStatus(cameraErrorMessage(e), true);
  } finally {
    syncStart();
  }
});

function showGame(): void {
  playing = true;
  home.hidden = true;
  stage.hidden = false;
  layout();
  game.start();
  syncPause();
  void keepAwake(true);
}

function showHome(message = ''): void {
  playing = false;
  game.stop();
  camera.stop();
  void keepAwake(false);
  exitFullscreen();
  stage.hidden = true;
  home.hidden = false;
  setHomeStatus(message, message !== '');
}

$('exit').addEventListener('click', () => showHome());

/* ควบคุม: ใช้ pointerdown เพื่อให้ยิงทันทีที่แตะ */

const press = (el: HTMLElement, action: () => void) => {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    action();
  });
  // กดด้วยคีย์บอร์ดหรือ screen reader จะมาเป็น click ที่ detail = 0
  el.addEventListener('click', (e) => {
    if (e.detail === 0) action();
  });
};
press($('fire'), () => game.fire());
press(reloadButton, () => game.reload());

stage.addEventListener('contextmenu', (e) => e.preventDefault());
// Safari ไม่สนใจ user-scalable=no ต้องกันซูมสองนิ้วเอง
document.addEventListener('gesturestart', (e) => {
  if (playing) e.preventDefault();
});

/* debug */

function setDebug(on: boolean): void {
  game.debug = on;
  debugButton.setAttribute('aria-pressed', String(on));
  $('debug-panel').hidden = !on;
  if (on) renderDebug(game.debugText());
}
debugButton.addEventListener('click', () => setDebug(!game.debug));
$('debug-mode').addEventListener('click', () => detector.cycle());
setDebug(new URLSearchParams(location.search).has('debug'));

/* ขนาดจอ การหมุน และการสลับแอป */

function layout(): void {
  if (playing) game.resize({ w: stage.clientWidth, h: stage.clientHeight });
}

function syncPause(): void {
  game.setPaused(portrait.matches || document.hidden);
}

new ResizeObserver(layout).observe(stage);
portrait.addEventListener('change', syncPause);

document.addEventListener('visibilitychange', async () => {
  syncPause();
  if (document.hidden || !playing) return;
  audio.unlock();
  void keepAwake(true);
  try {
    await camera.resume();
  } catch (e) {
    showHome(cameraErrorMessage(e));
  }
});
