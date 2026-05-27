import React, { useRef, useEffect, useState, useCallback } from 'react';

const CANVAS_WIDTH = 800;

const CANVAS_HEIGHT = 400;
const GROUND_Y = 310;

const levels = [
  { name: "Street Arena", bg: "#1e2937", floor: "#475569", difficulty: 1.0 },
  { name: "Temple Ruins", bg: "#334155", floor: "#64748b", difficulty: 1.3 },
  { name: "Neon District", bg: "#1e1b4b", floor: "#7c3aed", difficulty: 1.6 },
  { name: "Ancient Forest", bg: "#14532d", floor: "#4ade80", difficulty: 1.9 },
  { name: "Desert Ruins", bg: "#854d0e", floor: "#fcd34d", difficulty: 2.2 },
  { name: "Cyber Dojo", bg: "#1e1b4b", floor: "#22d3ee", difficulty: 2.5 },
  { name: "Volcano Crater", bg: "#7f1d1d", floor: "#f87171", difficulty: 2.8 },
];

const Fighter = (x, color, isPlayer) => ({
  x, y: GROUND_Y, width: 52, height: 98,
  velocityX: 0, velocityY: 0,
  health: 2800, maxHealth: 2800,
  color, isAttacking: false, attackType: null,
  facing: isPlayer ? 1 : -1, isPlayer,
  isBlocking: false,
  isStunned: false,
  stunEndTime: 0,
  lastAttackTime: 0,
  attackStartTime: 0,
  attackCooldown: {
    punch: 280, forwardPunch: 420, backPunch: 240,
    kick: 420, forwardKick: 520, backKick: 340,
    uppercut: 850, forwardUppercut: 920,
    jumpPunch: 340, jumpKick: 520, aerialUppercut: 920,
    fireball: 1200,
    specialPunch: 680, specialKick: 820, specialUppercut: 1350, specialFireball: 1600
  },
  startupDelay: {
    punch: 40, forwardPunch: 80, backPunch: 30,
    kick: 60, forwardKick: 110, backKick: 50,
    uppercut: 140, forwardUppercut: 160,
    jumpPunch: 50, jumpKick: 90, aerialUppercut: 130,
    fireball: 90,
    specialPunch: 120, specialKick: 150, specialUppercut: 200, specialFireball: 180
  }
});

function App() {
  const canvasRef = useRef(null);
  const [gameState, setGameState] = useState('playing');
  const [winner, setWinner] = useState('');
  const [currentLevel, setCurrentLevel] = useState(0);

  const keys = useRef({});
  const playerRef = useRef(Fighter(150, '#3b82f6', true));
  const enemyRef = useRef(Fighter(550, '#ef4444', false));
  const projectilesRef = useRef([]);
  const animationFrameRef = useRef(null);

  useEffect(() => {
    const down = (e) => keys.current[e.key.toLowerCase()] = true;
    const up = (e) => keys.current[e.key.toLowerCase()] = false;
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const resetLevel = () => {
    playerRef.current = Fighter(150, '#3b82f6', true);
    enemyRef.current = Fighter(550, '#ef4444', false);
    projectilesRef.current = [];
  };

  const nextLevel = () => {
    if (currentLevel < levels.length - 1) {
      setCurrentLevel(prev => prev + 1);
      resetLevel();
      setGameState('playing');
    } else {
      setGameState('ended');
      setWinner('🏆 YOU ARE THE ULTIMATE CHAMPION!');
    }
  };

  const updateFacing = (player, enemy) => {
    if (player.x < enemy.x) { player.facing = 1; enemy.facing = -1; }
    else { player.facing = -1; enemy.facing = 1; }
  };

  const isInAir = (fighter) => fighter.y < GROUND_Y - 10;
  const isSpecial = () => keys.current['shift'];

  const getAttackType = (baseKey, fighter) => {
    const inAir = isInAir(fighter);
    const special = isSpecial();
    const movingForward = (fighter.facing > 0 && (keys.current['d'] || keys.current['arrowright'])) ||
                          (fighter.facing < 0 && (keys.current['a'] || keys.current['arrowleft']));

    if (special) {
      if (baseKey === 'j') return 'specialPunch';
      if (baseKey === 'k') return 'specialKick';
      if (baseKey === 'u') return 'specialUppercut';
      if (baseKey === 'f') return 'specialFireball';
    }
    if (inAir) {
      if (baseKey === 'j') return 'jumpPunch';
      if (baseKey === 'k') return 'jumpKick';
      if (baseKey === 'u') return 'aerialUppercut';
    }
    if (baseKey === 'f') return 'fireball';
    if (movingForward) {
      if (baseKey === 'j') return 'forwardPunch';
      if (baseKey === 'k') return 'forwardKick';
      if (baseKey === 'u') return 'forwardUppercut';
    }
    return baseKey;
  };

  const canAttack = (fighter, attackType) => {
    if (fighter.isStunned) return false;
    const now = Date.now();
    return now - fighter.lastAttackTime > (fighter.attackCooldown[attackType] || 300);
  };

  const applyStun = (fighter, duration) => {
    fighter.isStunned = true;
    fighter.stunEndTime = Date.now() + duration;
  };

  const performAttack = (fighter, type) => {
    if (!canAttack(fighter, type) || fighter.isAttacking) return false;
    fighter.isAttacking = true;
    fighter.attackType = type;
    fighter.lastAttackTime = Date.now();
    fighter.attackStartTime = Date.now();

    const duration = type.includes('special') ? 480 : type.includes('uppercut') ? 400 : 240;
    setTimeout(() => { fighter.isAttacking = false; fighter.attackType = null; }, duration);
    return true;
  };

  const isAttackActive = (fighter) => {
    if (!fighter.isAttacking) return false;
    const elapsed = Date.now() - fighter.attackStartTime;
    const startup = fighter.startupDelay[fighter.attackType] || 60;
    return elapsed > startup;
  };

  const checkCollision = (a, b) => {
    return !(a.x + a.width < b.x || a.x > b.x + b.width || 
             a.y + a.height < b.y || a.y > b.y + b.height);
  };

  const drawBackground = (ctx, level, lvlIndex) => {
    ctx.fillStyle = level.bg;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.fillStyle = level.floor;
    ctx.fillRect(0, GROUND_Y + 75, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Enhanced background details
    if (lvlIndex === 0) { // Street
      ctx.fillStyle = "#64748b"; ctx.fillRect(120, 220, 80, 100); ctx.fillRect(600, 220, 80, 100);
    }
    if (lvlIndex === 1) { // Temple
      ctx.fillStyle = "#78350f"; ctx.fillRect(100, 200, 80, 120); ctx.fillRect(620, 200, 80, 120);
    }
    if (lvlIndex === 2) { // Neon
      ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 4;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath(); ctx.moveTo(80 + i*110, 80); ctx.lineTo(80 + i*110, 280); ctx.stroke();
      }
    }
    if (lvlIndex === 3) { // Forest
      ctx.fillStyle = "#166534"; ctx.fillRect(80, 180, 60, 140); ctx.fillRect(660, 180, 60, 140);
      ctx.fillStyle = "#4ade80"; ctx.beginPath(); ctx.arc(150, 140, 45, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(650, 130, 50, 0, Math.PI*2); ctx.fill();
    }
    if (lvlIndex === 4) { // Desert
      ctx.fillStyle = "#d97706"; ctx.fillRect(90, 210, 100, 110); ctx.fillRect(610, 210, 100, 110);
    }
    if (lvlIndex === 5) { // Cyber
      ctx.strokeStyle = "#67e8f9"; ctx.lineWidth = 6;
      ctx.strokeRect(100, 150, 80, 80); ctx.strokeRect(620, 150, 80, 80);
    }
    if (lvlIndex === 6) { // Volcano
      ctx.fillStyle = "#b45309"; ctx.fillRect(80, 190, 120, 130); ctx.fillRect(600, 190, 120, 130);
    }
  };

  const drawFighter = (ctx, fighter) => {
    const { x, y, facing, isAttacking, attackType, color, isBlocking, isStunned } = fighter;
    const baseX = x + 26;
    const inAir = isInAir(fighter);
    const isSpecialMove = attackType?.includes('special');
    const isWindingUp = isAttacking && !isAttackActive(fighter);
    const shake = isStunned ? Math.sin(Date.now() / 25) * 4 : 0;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.ellipse(baseX + shake, GROUND_Y + 92, 32, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Legs
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(x + 14, y + 52, 14, 46);
    ctx.fillRect(x + 30, y + 52, 14, 46);

    // Boots
    ctx.fillStyle = '#111827';
    ctx.fillRect(x + 10, y + 90, 20, 12);
    ctx.fillRect(x + 28, y + 90, 20, 12);

    // Torso with shading
    ctx.fillStyle = color;
    ctx.fillRect(x + 12, y + 28, 34, 45);
    ctx.fillStyle = '#1e40af';
    ctx.fillRect(x + 16, y + 32, 12, 28);

    // Block Effect
    if (isBlocking && !inAir) {
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 7;
      ctx.globalAlpha = 0.6;
      ctx.strokeRect(x + 6, y + 18, 42, 65);
      ctx.globalAlpha = 1.0;
    }

    // Arms
    ctx.strokeStyle = isSpecialMove ? '#fbbf24' : '#1e40af';
    ctx.lineWidth = isSpecialMove ? 17 : 14;
    ctx.lineCap = 'round';

    let leftArm = -25, rightArm = 35;
    if (isAttacking) {
      if (isWindingUp) rightArm = facing > 0 ? -55 : 55;
      else if (isSpecialMove) { rightArm = facing > 0 ? -110 : 110; leftArm = facing > 0 ? -70 : 70; }
      else if (attackType?.includes('kick')) rightArm = facing > 0 ? 95 : -95;
      else if (attackType?.includes('uppercut')) rightArm = facing > 0 ? -105 : 105;
      else rightArm = facing > 0 ? -78 : 78;
    }

    ctx.beginPath();
    ctx.moveTo(x + 16, y + 40);
    ctx.lineTo(x + 16 + Math.cos((leftArm - 30) * Math.PI / 180) * 32, y + 40 + Math.sin((leftArm - 30) * Math.PI / 180) * 32);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x + 38, y + 40);
    ctx.lineTo(x + 38 + Math.cos((rightArm + 35) * Math.PI / 180) * 36, y + 40 + Math.sin((rightArm + 35) * Math.PI / 180) * 36);
    ctx.stroke();

    // Gloves
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(x + (facing > 0 ? 38 : 8), y + 32, 14, 14);

    // Head
    ctx.fillStyle = '#fcd34d';
    ctx.beginPath();
    ctx.arc(baseX + shake, y + 22, 19, 0, Math.PI * 2);
    ctx.fill();

    // Helmet
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(x + 13, y + 8, 30, 16);

    // Eyes
    ctx.fillStyle = isStunned ? '#f59e0b' : '#111827';
    ctx.fillRect(x + 19, y + 18, 7, 8);
    ctx.fillRect(x + 30, y + 18, 7, 8);

    // Attack Glow
    if (isAttacking && !isWindingUp) {
      ctx.fillStyle = isSpecialMove ? 'rgba(234, 179, 8, 0.95)' : 'rgba(248, 113, 113, 0.9)';
      const ax = facing > 0 ? x + 48 : x - 38;
      ctx.fillRect(ax, y + 22, 58, 48);
    }
  };

  const gameLoop = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const player = playerRef.current;
    const enemy = enemyRef.current;
    const level = levels[currentLevel];
    const now = Date.now();

    if (player.isStunned && now > player.stunEndTime) player.isStunned = false;
    if (enemy.isStunned && now > enemy.stunEndTime) enemy.isStunned = false;

    drawBackground(ctx, level, currentLevel);
    updateFacing(player, enemy);

    // Movement
    player.velocityX = 0;
    if (!player.isStunned) {
      if (keys.current['a'] || keys.current['arrowleft']) player.velocityX = -6.2;
      if (keys.current['d'] || keys.current['arrowright']) player.velocityX = 6.2;
    }
    player.isBlocking = !!(keys.current['s'] || keys.current['arrowdown']) && !isInAir(player) && !player.isStunned;

    if (!player.isStunned && (keys.current['w'] || keys.current[' '] || keys.current['arrowup']) && player.y >= GROUND_Y) {
      player.velocityY = -19.5;
    }

    // Attacks
    if (!player.isAttacking && !player.isStunned) {
      if (keys.current['j']) performAttack(player, getAttackType('j', player));
      if (keys.current['k']) {
        const type = getAttackType('k', player);
        performAttack(player, type);
        if (type.includes('kick') && (type.includes('jump') || type.includes('forward'))) player.velocityX += player.facing * 4.5;
      }
      if (keys.current['u']) performAttack(player, getAttackType('u', player));
      if (keys.current['f'] && !isInAir(player)) {
        const type = getAttackType('f', player);
        performAttack(player, type);
        const isSpec = type.includes('special');
        projectilesRef.current.push({
          x: player.facing > 0 ? player.x + 62 : player.x - 12,
          y: player.y + 28,
          velocityX: player.facing * (isSpec ? 15 : 12),
          owner: 'player',
          isSpecial: isSpec
        });
      }
    }

    // Physics
    player.x += player.velocityX;
    player.y += player.velocityY;
    player.velocityY += 0.9;
    if (player.y > GROUND_Y) { player.y = GROUND_Y; player.velocityY = 0; }
    player.x = Math.max(30, Math.min(CANVAS_WIDTH - 80, player.x));

    // AI
    const diff = level.difficulty;
    const dist = enemy.x - player.x;
    if (!enemy.isStunned) {
      if (Math.abs(dist) > 110) {
        enemy.velocityX = (dist > 0 ? -4 : 4) * diff;
      } else if (Math.random() < 0.035 * diff && !enemy.isAttacking) {
        const moves = ['punch', 'kick', 'uppercut', 'specialPunch'];
        performAttack(enemy, moves[Math.floor(Math.random() * moves.length)]);
      }
    }

    enemy.x += enemy.velocityX;
    enemy.y += enemy.velocityY;
    enemy.velocityY += 0.9;
    if (enemy.y > GROUND_Y) { enemy.y = GROUND_Y; enemy.velocityY = 0; }
    enemy.x = Math.max(30, Math.min(CANVAS_WIDTH - 80, enemy.x));

    // Projectiles
    projectilesRef.current = projectilesRef.current.filter(p => {
      p.x += p.velocityX;
      if (p.x < 0 || p.x > CANVAS_WIDTH) return false;

      ctx.fillStyle = p.isSpecial ? '#facc15' : '#fb923c';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.isSpecial ? 13 : 10, 0, Math.PI * 2); ctx.fill();

      const target = p.owner === 'player' ? enemy : player;
      if (checkCollision(p, { x: target.x + 10, y: target.y + 15, width: 32, height: 55 })) {
        target.health -= p.isSpecial ? 32 : 18;
        if (p.isSpecial) applyStun(target, 800);
        return false;
      }
      return true;
    });

    // Melee Damage + Stun
    if (player.isAttacking && isAttackActive(player)) {
      let damage = 12, stunDuration = 0;
      if (player.attackType === 'specialPunch') { damage = 28; stunDuration = 650; }
      else if (player.attackType === 'specialKick') { damage = 34; stunDuration = 850; }
      else if (player.attackType === 'specialUppercut') { damage = 42; stunDuration = 1100; }
      else if (player.attackType === 'forwardUppercut' || player.attackType === 'aerialUppercut') { damage = 31; stunDuration = 600; }
      else if (player.attackType === 'forwardKick') { damage = 23; stunDuration = 400; }

      if (checkCollision({ x: player.facing > 0 ? player.x + 38 : player.x - 55, y: player.y + 12, width: 70, height: 55 }, enemy)) {
        const finalDamage = enemy.isBlocking ? damage * 0.3 : damage;
        enemy.health -= finalDamage;
        if (stunDuration > 0 && !enemy.isBlocking) applyStun(enemy, stunDuration);
      }
    }

    if (enemy.isAttacking && isAttackActive(enemy)) {
      let damage = 13, stunDuration = 0;
      if (enemy.attackType?.includes('special')) { damage = 26; stunDuration = 700; }

      if (checkCollision({ x: enemy.facing > 0 ? enemy.x + 38 : enemy.x - 48, y: enemy.y + 20, width: 58, height: 48 }, player)) {
        const finalDamage = player.isBlocking ? damage * 0.3 : damage;
        player.health -= finalDamage;
        if (stunDuration > 0 && !player.isBlocking) applyStun(player, stunDuration);
      }
    }

    drawFighter(ctx, player);
    drawFighter(ctx, enemy);

    // Health Bars
    const drawBar = (x, health, max, name, color) => {
      ctx.fillStyle = '#0f172a'; ctx.fillRect(x, 25, 230, 30);
      ctx.fillStyle = color; ctx.fillRect(x + 5, 29, Math.max(0, (health / max) * 220), 22);
      ctx.fillStyle = 'white'; ctx.font = 'bold 17px Arial'; ctx.fillText(name, x + 12, 20);
    };

    drawBar(40, player.health, player.maxHealth, `LEVEL ${currentLevel + 1} - PLAYER`, '#60a5fa');
    drawBar(CANVAS_WIDTH - 270, enemy.health, enemy.maxHealth, levels[currentLevel].name, '#f87171');

    if (player.health <= 0) {
      setGameState('ended'); setWinner('💀 ENEMY WINS');
    } else if (enemy.health <= 0) {
      nextLevel();
    }

    animationFrameRef.current = requestAnimationFrame(gameLoop);
  }, [currentLevel]);

  useEffect(() => {
    if (gameState === 'playing') {
      resetLevel();
      animationFrameRef.current = requestAnimationFrame(gameLoop);
    }
    return () => cancelAnimationFrame(animationFrameRef.current);
  }, [gameState, currentLevel, gameLoop]);

  const restartGame = () => {
    setCurrentLevel(0); setGameState('playing'); setWinner('');
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col items-center justify-center p-6">
      <h1 className="text-6xl font-black mb-4 text-red-500 tracking-widest">ULTIMATE FIGHTER</h1>
      <p className="text-gray-400 mb-6">Level {currentLevel + 1}: {levels[currentLevel].name}</p>

      <div className="relative shadow-2xl rounded-3xl overflow-hidden border-8 border-gray-700">
        <canvas ref={canvasRef} width={CANVAS_WIDTH} height={CANVAS_HEIGHT} className="bg-black" />

        {gameState === 'ended' && (
          <div className="absolute inset-0 bg-black/90 flex items-center justify-center rounded-3xl">
            <div className="text-center">
              <h2 className="text-6xl font-bold mb-8 text-yellow-400">{winner}</h2>
              <button onClick={restartGame} className="px-14 py-6 bg-red-600 hover:bg-red-700 text-3xl font-bold rounded-2xl transition hover:scale-110">
                PLAY AGAIN
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-8 text-center text-sm max-w-2xl">
        <strong>Controls:</strong><br />
        A/D ←→ Move • W/↑/Space Jump • S/↓ Block<br />
        J/K/U/F = Normal / Directional / Jump Attacks<br />
        <strong>Shift + J/K/U/F</strong> = Special Attacks<br />
        <span className="text-yellow-400">Strong attacks have wind-up + stun</span>
      </div>
    </div>
  );
}

export default App;jdkjkj