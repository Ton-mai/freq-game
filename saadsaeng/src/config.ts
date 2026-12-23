/** ค่าปรับแต่งทั้งหมดของเกมอยู่ไฟล์นี้ไฟล์เดียว */
export const CONFIG = {
  damage: { body: 20, head: 34 },
  maxHealth: 100,

  weapon: {
    magazine: 17,
    cooldownMs: 180,
    reloadMs: 1400,
  },

  /** โหมดฝึกเครื่องเดียว: เป้าที่เลือดหมดจะกลับมาเต็มหลังเวลานี้ */
  practiceReviveMs: 4000,

  camera: { width: 1280, height: 720 },

  detection: {
    numPoses: 4,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    /** จุดร่างกายที่ visibility ต่ำกว่านี้จะไม่ถูกใช้คำนวณกรอบ */
    minLandmarkVisibility: 0.5,
    /** ต้องเห็นอย่างน้อยกี่จุดจึงนับว่าเป็นคน */
    minVisibleLandmarks: 8,
    /** กรอบสองอันซ้อนกันเกินนี้ (IoU) ถือว่าเป็นคนเดียวกันที่ถูกตรวจซ้ำ */
    duplicateIou: 0.75,
    /** ไม่มีคำตอบนานเกินนี้ถือว่าตัวตรวจจับค้าง แล้วเปลี่ยนไปใช้โหมดสำรอง (เฟรมแรกเผื่อเวลา warm-up) */
    stallMs: 6000,
    firstFrameStallMs: 20000,
    /** ผิดพลาดติดกันกี่ครั้งจึงเปลี่ยนโหมด */
    maxErrors: 3,
    /** ซ่อนกรอบเมื่อไม่มีผลใหม่เกินเวลานี้ */
    staleMs: 700,
  },

  /** ปรับความถี่การตรวจจับอัตโนมัติ */
  schedule: {
    maxFps: 24,
    minFps: 4,
    /** สัดส่วนเวลาที่ยอมให้การตรวจจับใช้ */
    workerDuty: 0.85,
    mainThreadDuty: 0.35,
    /** ถ้า UI ช้ากว่านี้ ให้ลดความถี่การตรวจจับลงอีก */
    targetUiFps: 45,
    maxBackoff: 4,
    smoothing: 0.2,
    /** ไม่เว้นช่วงนานกว่านี้ไม่ว่าเครื่องจะช้าแค่ไหน */
    maxIntervalMs: 1000,
  },

  hitbox: {
    /** ขยายกรอบตัวจากจุดข้อต่อ คิดเป็นสัดส่วนของขนาดลำตัว */
    bodyPadding: 0.2,
    /** รัศมีหัวเทียบกับ ระยะหู / ความกว้างไหล่ / ระยะจมูกถึงไหล่ */
    headFromEars: 0.9,
    headFromShoulders: 0.32,
    headFromNeck: 0.6,
    /** เลื่อนวงหัวขึ้นจากกลางใบหน้าให้คลุมผม เทียบกับระยะถึงไหล่ */
    headLift: 0.12,
  },

  shot: {
    /** รอเฟรมที่ถ่ายหลังเหนี่ยวไกได้นานสุดเท่านี้ เกินแล้วถือว่าพลาด */
    judgeTimeoutMs: 1200,
  },

  tracking: {
    maxTargets: 4,
    /** ระยะที่คนเดิมขยับได้ระหว่างเฟรม เทียบกับเส้นทแยงของกรอบ */
    maxMoveRatio: 0.5,
    /** หายไปจากภาพนานเกินนี้จะลืมเป้า */
    forgetMs: 2500,
  },

  feedback: {
    vibrateFire: 25,
    vibrateHit: [30, 30, 50],
    vibrateEmpty: 8,
    recoilMs: 170,
    shakePx: 5,
    popupMs: 900,
    beamMs: 110,
  },
} as const;
