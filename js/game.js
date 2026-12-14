/**
 * Blind Gomoku（盲五子棋）核心遊戲邏輯與狀態機
 * 參考《魔鬼的計謀》（The Devil's Plan）監獄秘密遊戲規則：
 * - 棋子表面顏色（7 色）與真實陣營歸屬（玩家 1 / 玩家 2 或電腦）完全脫鉤
 * - 電腦模式下，電腦永遠跟隨玩家上一手所使用的顏色
 * - 好友面對面模式下，每位玩家落子前皆可自由選擇任意顏色
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BlindGomoku = root.BlindGomoku || {};
    root.BlindGomoku.Game = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BOARD_SIZE = 15;

  var PLAYERS = {
    NONE: 0,
    P1: 1, // 電腦模式中代表人類玩家；雙人模式代表玩家 1
    P2: 2  // 電腦模式中代表電腦 AI；雙人模式代表玩家 2
  };

  var MODES = {
    PVE: 'pve', // 對戰電腦
    PVP: 'pvp'  // 好友面對面（離線雙人）
  };

  var DIFFICULTIES = {
    EASY: 'easy',
    MEDIUM: 'medium',
    HARD: 'hard'
  };

  // 七種寶石質感棋子顏色定義
  var COLORS = [
    {
      id: 0,
      key: 'crimson',
      name: '緋紅',
      enName: 'Ruby',
      hex: '#E11D48',
      light: '#FDA4AF',
      dark: '#881337',
      glow: 'rgba(225, 29, 72, 0.55)'
    },
    {
      id: 1,
      key: 'amber',
      name: '琥珀',
      enName: 'Amber',
      hex: '#F97316',
      light: '#FDBA74',
      dark: '#7C2D12',
      glow: 'rgba(249, 115, 22, 0.55)'
    },
    {
      id: 2,
      key: 'gold',
      name: '燦金',
      enName: 'Gold',
      hex: '#EAB308',
      light: '#FEF08A',
      dark: '#713F12',
      glow: 'rgba(234, 179, 8, 0.55)'
    },
    {
      id: 3,
      key: 'emerald',
      name: '翡翠',
      enName: 'Emerald',
      hex: '#10B981',
      light: '#6EE7B7',
      dark: '#064E3B',
      glow: 'rgba(16, 185, 129, 0.55)'
    },
    {
      id: 4,
      key: 'cyan',
      name: '冰青',
      enName: 'Cyan',
      hex: '#06B6D4',
      light: '#A5F3FC',
      dark: '#164E63',
      glow: 'rgba(6, 182, 212, 0.55)'
    },
    {
      id: 5,
      key: 'sapphire',
      name: '靛藍',
      enName: 'Sapphire',
      hex: '#3B82F6',
      light: '#93C5FD',
      dark: '#1E3A8A',
      glow: 'rgba(59, 130, 246, 0.55)'
    },
    {
      id: 6,
      key: 'amethyst',
      name: '紫晶',
      enName: 'Amethyst',
      hex: '#A855F7',
      light: '#E9D5FF',
      dark: '#581C87',
      glow: 'rgba(168, 85, 247, 0.55)'
    }
  ];

  function createEmptyGrid(size) {
    var grid = [];
    for (var r = 0; r < size; r++) {
      var row = [];
      for (var c = 0; c < size; c++) {
        row.push(null);
      }
      grid.push(row);
    }
    return grid;
  }

  /**
   * 建立盲五子棋遊戲實例
   */
  function BlindGomokuGame(options) {
    options = options || {};
    this.size = options.size || BOARD_SIZE;
    this.mode = options.mode || MODES.PVE;
    this.difficulty = options.difficulty || DIFFICULTIES.MEDIUM;
    this.firstPlayer = options.firstPlayer || PLAYERS.P1;
    this.allowPeek = Boolean(options.allowPeek);
    this.maxPeeks = options.maxPeeks || 2;
    this.reset();
  }

  BlindGomokuGame.prototype.configure = function (options) {
    if (options.mode) this.mode = options.mode;
    if (options.difficulty) this.difficulty = options.difficulty;
    if (options.firstPlayer) this.firstPlayer = options.firstPlayer;
    if (typeof options.allowPeek === 'boolean') this.allowPeek = options.allowPeek;
    this.reset();
  };

  BlindGomokuGame.prototype.reset = function () {
    this.grid = createEmptyGrid(this.size);
    this.currentPlayer = this.firstPlayer;
    this.selectedColorId = 0; // 預設選中第 1 色（緋紅），落子前可自由切換
    this.lastPlayerColorId = null; // PVE 模式下紀錄人類玩家上一手使用的顏色
    this.moveHistory = [];
    this.status = 'playing'; // 'playing' | 'won' | 'draw' | 'surrendered'
    this.winner = PLAYERS.NONE;
    this.winningCells = [];
    this.peeksRemaining = {
      1: this.allowPeek ? this.maxPeeks : 0,
      2: this.allowPeek ? this.maxPeeks : 0
    };
  };

  BlindGomokuGame.prototype.isValidColor = function (colorId) {
    return typeof colorId === 'number' && colorId >= 0 && colorId < COLORS.length && Math.floor(colorId) === colorId;
  };

  BlindGomokuGame.prototype.selectColor = function (colorId) {
    if (!this.isValidColor(colorId)) {
      return false;
    }
    this.selectedColorId = colorId;
    return true;
  };

  /**
   * 取得電腦這一步應該使用的顏色：
   * 規則：電腦永遠跟隨玩家上一手使用的顏色（若電腦先手第 1 步尚無紀錄，則隨機選一色）
   */
  BlindGomokuGame.prototype.getComputerColorId = function () {
    if (this.lastPlayerColorId !== null && this.isValidColor(this.lastPlayerColorId)) {
      return this.lastPlayerColorId;
    }
    return Math.floor(Math.random() * COLORS.length);
  };

  BlindGomokuGame.prototype.isInside = function (row, col) {
    return row >= 0 && row < this.size && col >= 0 && col < this.size;
  };

  BlindGomokuGame.prototype.isEmpty = function (row, col) {
    return this.isInside(row, col) && this.grid[row][col] === null;
  };

  /**
   * 執行落子
   * @param {number} row 列索引 (0 ~ 14)
   * @param {number} col 行索引 (0 ~ 14)
   * @param {number} [explicitColorId] 指定顏色（PVE 電腦落子時仍會強制覆寫為玩家上一手顏色）
   */
  BlindGomokuGame.prototype.placePiece = function (row, col, explicitColorId) {
    if (this.status !== 'playing') {
      return { ok: false, reason: 'game_over' };
    }
    if (!this.isInside(row, col)) {
      return { ok: false, reason: 'out_of_bounds' };
    }
    if (!this.isEmpty(row, col)) {
      return { ok: false, reason: 'occupied' };
    }

    var player = this.currentPlayer;
    var colorId;

    if (this.mode === MODES.PVE && player === PLAYERS.P2) {
      // 電腦落子：強制跟隨人類玩家上一手使用的顏色
      colorId = this.getComputerColorId();
    } else {
      colorId = this.isValidColor(explicitColorId) ? explicitColorId : this.selectedColorId;
    }

    if (!this.isValidColor(colorId)) {
      colorId = 0;
    }

    var moveNumber = this.moveHistory.length + 1;
    var cellData = {
      owner: player,
      colorId: colorId,
      moveNumber: moveNumber,
      row: row,
      col: col
    };

    this.grid[row][col] = cellData;
    this.moveHistory.push({
      owner: player,
      colorId: colorId,
      moveNumber: moveNumber,
      row: row,
      col: col,
      prevLastPlayerColorId: this.lastPlayerColorId
    });

    // 若為 PVE 模式的人類玩家落子，更新 lastPlayerColorId 供電腦下一手跟色
    if (this.mode === MODES.PVE && player === PLAYERS.P1) {
      this.lastPlayerColorId = colorId;
    }

    // 同步當前預設選色（雙人模式下預設帶入當前顏色，玩家落子前可隨時改選）
    if (this.mode === MODES.PVP || player === PLAYERS.P1) {
      this.selectedColorId = colorId;
    }

    // 檢查是否達成同陣營 5 連線（與棋子表面顏色無關）
    var winLine = this.checkWinFrom(row, col, player);
    if (winLine) {
      this.status = 'won';
      this.winner = player;
      this.winningCells = winLine;
      return {
        ok: true,
        move: cellData,
        status: this.status,
        winner: this.winner,
        winningCells: this.winningCells
      };
    }

    // 檢查是否和局（棋盤已滿）
    if (this.moveHistory.length >= this.size * this.size) {
      this.status = 'draw';
      this.winner = PLAYERS.NONE;
      return {
        ok: true,
        move: cellData,
        status: this.status,
        winner: PLAYERS.NONE,
        winningCells: []
      };
    }

    // 切換回合
    this.currentPlayer = player === PLAYERS.P1 ? PLAYERS.P2 : PLAYERS.P1;

    return {
      ok: true,
      move: cellData,
      status: this.status,
      nextPlayer: this.currentPlayer
    };
  };

  /**
   * 檢查從 (row, col) 出發是否形成同陣營 (owner) 5 子以上連線
   * 注意：只比對 cell.owner === owner，完全忽略 cell.colorId
   */
  BlindGomokuGame.prototype.checkWinFrom = function (row, col, owner) {
    var directions = [
      [0, 1],  // 橫向
      [1, 0],  // 縱向
      [1, 1],  // 主對角線 ↘
      [1, -1]  // 副對角線 ↙
    ];

    for (var d = 0; d < directions.length; d++) {
      var dr = directions[d][0];
      var dc = directions[d][1];
      var line = [{ row: row, col: col }];

      // 正向延伸
      var r = row + dr;
      var c = col + dc;
      while (this.isInside(r, c) && this.grid[r][c] && this.grid[r][c].owner === owner) {
        line.push({ row: r, col: c });
        r += dr;
        c += dc;
      }

      // 反向延伸
      r = row - dr;
      c = col - dc;
      while (this.isInside(r, c) && this.grid[r][c] && this.grid[r][c].owner === owner) {
        line.unshift({ row: r, col: c });
        r -= dr;
        c -= dc;
      }

      if (line.length >= 5) {
        return line;
      }
    }

    return null;
  };

  /**
   * 悔棋功能
   * - PVP 模式：退回 1 步
   * - PVE 模式：若輪到玩家，退回電腦與玩家共 2 步（若只有 1 步電腦先手則不退回玩家前）
   */
  BlindGomokuGame.prototype.undo = function () {
    if (this.status !== 'playing' || this.moveHistory.length === 0) {
      return false;
    }

    if (this.mode === MODES.PVP) {
      var last = this.moveHistory.pop();
      this.grid[last.row][last.col] = null;
      this.currentPlayer = last.owner;
      this.selectedColorId = last.colorId;
      return true;
    }

    // PVE 模式：退回到人類玩家的上一個回合
    if (this.currentPlayer !== PLAYERS.P1) {
      return false;
    }
    // 至少要有人類玩家下過的一步才能悔棋
    var hasHumanMove = this.moveHistory.some(function (m) {
      return m.owner === PLAYERS.P1;
    });
    if (!hasHumanMove) {
      return false;
    }

    while (this.moveHistory.length > 0) {
      var popped = this.moveHistory.pop();
      this.grid[popped.row][popped.col] = null;
      this.lastPlayerColorId = popped.prevLastPlayerColorId;
      if (popped.owner === PLAYERS.P1) {
        this.currentPlayer = PLAYERS.P1;
        this.selectedColorId = popped.colorId;
        break;
      }
    }
    return true;
  };

  /**
   * 投降並揭曉全盤真相
   */
  BlindGomokuGame.prototype.surrender = function () {
    if (this.status !== 'playing') {
      return false;
    }
    this.status = 'surrendered';
    this.winner = this.currentPlayer === PLAYERS.P1 ? PLAYERS.P2 : PLAYERS.P1;
    return true;
  };

  /**
   * 使用記憶窺視機會（選用輔助功能）
   */
  BlindGomokuGame.prototype.consumePeek = function (player) {
    var target = player || this.currentPlayer;
    if (!this.allowPeek || this.status !== 'playing') {
      return false;
    }
    if ((this.peeksRemaining[target] || 0) <= 0) {
      return false;
    }
    this.peeksRemaining[target] -= 1;
    return true;
  };

  /**
   * 匯出純陣營數字矩陣供 AI 運算使用（0: 空, 1: P1, 2: P2）
   */
  BlindGomokuGame.prototype.getOwnerMatrix = function () {
    var matrix = [];
    for (var r = 0; r < this.size; r++) {
      var row = [];
      for (var c = 0; c < this.size; c++) {
        row.push(this.grid[r][c] ? this.grid[r][c].owner : PLAYERS.NONE);
      }
      matrix.push(row);
    }
    return matrix;
  };

  BlindGomokuGame.prototype.getLastMove = function () {
    if (this.moveHistory.length === 0) return null;
    return this.moveHistory[this.moveHistory.length - 1];
  };

  return {
    BOARD_SIZE: BOARD_SIZE,
    PLAYERS: PLAYERS,
    MODES: MODES,
    DIFFICULTIES: DIFFICULTIES,
    COLORS: COLORS,
    BlindGomokuGame: BlindGomokuGame
  };
});
