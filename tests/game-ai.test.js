/**
 * Blind Gomoku 核心規則與三段難度 AI 自動化測試腳本
 */
'use strict';

const assert = require('assert');
const GameMod = require('../js/game.js');
const AI = require('../js/ai.js');

const { BlindGomokuGame, COLORS, PLAYERS, MODES } = GameMod;

function runTests() {
  console.log('▶ 開始執行 Blind Gomoku 自動化驗證...');

  // 1. 驗證提供 7 種顏色
  assert.strictEqual(COLORS.length, 7, '必須提供剛好 7 種棋子顏色');
  COLORS.forEach((c, idx) => {
    assert.strictEqual(c.id, idx, `顏色索引應為 ${idx}`);
  });
  console.log('  ✓ 測試 1 通過：7 種棋子顏色定義完整');

  // 2. 驗證電腦模式下，電腦永遠跟隨玩家上一手使用的顏色 + 悔棋狀態還原
  const pveGame = new BlindGomokuGame({ mode: MODES.PVE, difficulty: 'medium' });
  pveGame.selectColor(3); // 玩家選翡翠綠 (id=3)
  const m1 = pveGame.placePiece(7, 7);
  assert.strictEqual(m1.ok, true);
  assert.strictEqual(m1.move.colorId, 3);
  assert.strictEqual(pveGame.currentPlayer, PLAYERS.P2);

  // 輪到電腦落子，即使外部傳入顏色 6，電腦也必須強制跟隨玩家上一手的顏色 3
  const m2 = pveGame.placePiece(7, 8, 6);
  assert.strictEqual(m2.ok, true);
  assert.strictEqual(m2.move.owner, PLAYERS.P2);
  assert.strictEqual(m2.move.colorId, 3, '電腦必須強制跟隨玩家上一手的顏色 (3)');

  // 玩家下一手改選紫晶 (id=6)
  pveGame.selectColor(6);
  const m3 = pveGame.placePiece(8, 7);
  assert.strictEqual(m3.move.colorId, 6);

  // 電腦下一手必須跟著變成紫晶 (id=6)
  const m4 = pveGame.placePiece(8, 8);
  assert.strictEqual(m4.move.colorId, 6, '電腦必須強制跟隨玩家最新一手的顏色 (6)');

  // 測試 PVE 悔棋：退回電腦與玩家這輪的 2 步，lastPlayerColorId 應還原為 3
  assert.strictEqual(pveGame.undo(), true);
  assert.strictEqual(pveGame.moveHistory.length, 2);
  assert.strictEqual(pveGame.lastPlayerColorId, 3, '悔棋後電腦跟色紀錄應還原為上一輪的 3');
  console.log('  ✓ 測試 2 通過：電腦永遠跟隨玩家上一手顏色及悔棋還原正確');

  // 3. 驗證盲棋勝負判定：同色不同陣營不算贏，不同色同陣營算贏
  const blindWinGame = new BlindGomokuGame({ mode: MODES.PVP });
  // 製造橫排 (5,0)~(5,4) 全部都是顏色 0（緋紅），但由 P1 與 P2 交錯落下
  blindWinGame.placePiece(5, 0, 0); // P1
  blindWinGame.placePiece(5, 1, 0); // P2
  blindWinGame.placePiece(5, 2, 0); // P1
  blindWinGame.placePiece(5, 3, 0); // P2
  const notWinRes = blindWinGame.placePiece(5, 4, 0); // P1
  assert.strictEqual(notWinRes.status, 'playing', '同色但不同玩家的 5 顆連線絕不能判贏');

  // 接著讓 P1 在第 10 列用 5 種完全不同的顏色連成 5 子
  const pvpGame = new BlindGomokuGame({ mode: MODES.PVP });
  for (let i = 0; i < 4; i++) {
    pvpGame.selectColor(i); // P1 每次選不同色 (0, 1, 2, 3)
    pvpGame.placePiece(10, i);
    pvpGame.selectColor(6 - i); // P2 在別處每次選不同色落子
    pvpGame.placePiece(2, i);
  }
  pvpGame.selectColor(5); // P1 第 5 顆選靛藍 (id=5)
  const winRes = pvpGame.placePiece(10, 4);
  assert.strictEqual(winRes.status, 'won', '同陣營即使 5 顆顏色全不同也必須判贏');
  assert.strictEqual(winRes.winner, PLAYERS.P1);
  assert.strictEqual(winRes.winningCells.length, 5);
  console.log('  ✓ 測試 3 通過：盲棋陣營勝負判定與雙人面對面每步自由選色正確');

  // 4. 驗證 Easy / Medium / Hard 三段難度 AI 決策與速度
  ['easy', 'medium', 'hard'].forEach((diff) => {
    const g = new BlindGomokuGame({ mode: MODES.PVE, difficulty: diff });
    g.placePiece(7, 7, 2); // P1 天元
    const start = Date.now();
    const move = AI.chooseMove(g.getOwnerMatrix(), diff, PLAYERS.P2, PLAYERS.P1);
    const elapsed = Date.now() - start;
    assert.ok(move && g.isEmpty(move.row, move.col), `${diff} AI 必須回傳合法空位`);
    assert.ok(elapsed < 1000, `${diff} AI 運算耗時過長: ${elapsed}ms`);
  });

  // 驗證 Hard AI 必擋玩家衝四 & 必下自己連五
  const defenseGame = new BlindGomokuGame({ mode: MODES.PVE, difficulty: 'hard' });
  // P2 把 (6, 2) 堵住，P1 在 (6,3), (6,4), (6,5), (6,6) 形成衝四，唯一必救點為 (6,7)
  defenseGame.grid[6][2] = { owner: PLAYERS.P2, colorId: 0, moveNumber: 1, row: 6, col: 2 };
  defenseGame.grid[6][3] = { owner: PLAYERS.P1, colorId: 1, moveNumber: 2, row: 6, col: 3 };
  defenseGame.grid[6][4] = { owner: PLAYERS.P1, colorId: 2, moveNumber: 3, row: 6, col: 4 };
  defenseGame.grid[6][5] = { owner: PLAYERS.P1, colorId: 3, moveNumber: 4, row: 6, col: 5 };
  defenseGame.grid[6][6] = { owner: PLAYERS.P1, colorId: 4, moveNumber: 5, row: 6, col: 6 };

  const blockMove = AI.chooseMove(defenseGame.getOwnerMatrix(), 'hard', PLAYERS.P2, PLAYERS.P1);
  assert.deepStrictEqual(blockMove, { row: 6, col: 7 }, '困難 AI 必須精準攔截玩家的衝四必殺點');

  // 若 AI 自己同時也有四連可連五，應優先連五獲勝
  defenseGame.grid[9][3] = { owner: PLAYERS.P2, colorId: 0, moveNumber: 6, row: 9, col: 3 };
  defenseGame.grid[9][4] = { owner: PLAYERS.P2, colorId: 0, moveNumber: 7, row: 9, col: 4 };
  defenseGame.grid[9][5] = { owner: PLAYERS.P2, colorId: 0, moveNumber: 8, row: 9, col: 5 };
  defenseGame.grid[9][6] = { owner: PLAYERS.P2, colorId: 0, moveNumber: 9, row: 9, col: 6 };

  const winMove = AI.chooseMove(defenseGame.getOwnerMatrix(), 'hard', PLAYERS.P2, PLAYERS.P1);
  assert.ok(
    winMove.row === 9 && (winMove.col === 2 || winMove.col === 7),
    '困難 AI 自己可連五時必須優先直接獲勝'
  );
  console.log('  ✓ 測試 4 通過：Easy / Medium / Hard 三段難度 AI 攻防邏輯與反應速度驗證通過');

  console.log('🎉 所有自動化測試全數通過！');
}

runTests();
