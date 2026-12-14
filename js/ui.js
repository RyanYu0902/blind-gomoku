/**
 * Blind Gomoku（盲五子棋）介面互動、iPhone 觸控十字準星瞄準與高解析度棋盤控制器
 */
(function () {
  'use strict';

  var GameModule = window.BlindGomoku.Game;
  var AI = window.BlindGomoku.AI;
  var Sound = window.BlindGomoku.Audio;

  var COLORS = GameModule.COLORS;
  var PLAYERS = GameModule.PLAYERS;
  var MODES = GameModule.MODES;

  var DIFFICULTY_DESCRIPTIONS = {
    easy: '初階記憶試煉：電腦攻防較溫和並偶有破綻，適合練習盲棋色彩記憶。',
    medium: '戰術攻防博弈：電腦會積極攔截活三與四連威脅，攻守均衡。',
    hard: '魔鬼深算 AI：多步前瞻搜尋搭配完美陣營記憶，重現《魔鬼的計謀》高壓對局。'
  };

  // DOM 節點參照
  var boardArea = document.querySelector('.board-area');
  var boardFrame = document.getElementById('boardFrame');
  var canvas = document.getElementById('gomokuCanvas');
  var ctx = canvas.getContext('2d');

  var paletteBar = document.getElementById('paletteBar');
  var paletteStepTag = document.getElementById('paletteStepTag');
  var colorDock = document.getElementById('colorDock');
  var selectedColorNameEl = document.getElementById('selectedColorName');
  var palettePromptEl = document.getElementById('palettePrompt');

  // 設定抽屜與控制項
  var settingsDrawer = document.getElementById('settingsDrawer');
  var drawerBackdrop = document.getElementById('drawerBackdrop');
  var btnOpenSettings = document.getElementById('btnOpenSettings');
  var btnCloseSettings = document.getElementById('btnCloseSettings');
  var btnDoneSettings = document.getElementById('btnDoneSettings');

  var modeButtons = document.querySelectorAll('[data-mode]');
  var diffButtons = document.querySelectorAll('[data-difficulty]');
  var firstButtons = document.querySelectorAll('[data-first]');
  var pveSettingsBlock = document.getElementById('pveSettingsBlock');
  var pvpSettingsBlock = document.getElementById('pvpSettingsBlock');
  var difficultyDescEl = document.getElementById('difficultyDesc');
  var toggleAllowPeek = document.getElementById('toggleAllowPeek');
  var toggleTabletopFlip = document.getElementById('toggleTabletopFlip');

  // 桌面端狀態面板
  var moveCounterEl = document.getElementById('moveCounter');
  var turnCardEl = document.getElementById('turnCard');
  var turnTitleEl = document.getElementById('turnTitle');
  var turnSubtitleEl = document.getElementById('turnSubtitle');
  var computerColorBox = document.getElementById('computerColorBox');
  var computerFollowSwatch = document.getElementById('computerFollowSwatch');
  var computerFollowText = document.getElementById('computerFollowText');

  // 手機端緊湊 HUD 狀態橫幅
  var mobileHud = document.getElementById('mobileHud');
  var mobileTurnDot = document.getElementById('mobileTurnDot');
  var mobileTurnText = document.getElementById('mobileTurnText');
  var mobileFollowPill = document.getElementById('mobileFollowPill');
  var mobileFollowSwatch = document.getElementById('mobileFollowSwatch');
  var mobileFollowName = document.getElementById('mobileFollowName');
  var mobileMoveCounter = document.getElementById('mobileMoveCounter');

  // 動作按鈕（桌面端與手機端同步）
  var btnUndo = document.getElementById('btnUndo');
  var btnUndoMobile = document.getElementById('btnUndoMobile');
  var btnPeek = document.getElementById('btnPeek');
  var btnPeekMobile = document.getElementById('btnPeekMobile');
  var btnSurrender = document.getElementById('btnSurrender');
  var btnSurrenderMobile = document.getElementById('btnSurrenderMobile');
  var btnConfirmMove = document.getElementById('btnConfirmMove');

  var btnNewGameTop = document.getElementById('btnNewGameTop');
  var btnPlayAgainMobile = document.getElementById('btnPlayAgainMobile');
  var btnSound = document.getElementById('btnSound');
  var btnSoundMobile = document.getElementById('btnSoundMobile');
  var btnRules = document.getElementById('btnRules');
  var rulesModal = document.getElementById('rulesModal');
  var btnCloseRules = document.getElementById('btnCloseRules');
  var btnGotItRules = document.getElementById('btnGotItRules');

  // 真相復盤控制（桌面端與手機端同步）
  var revealControls = document.getElementById('revealControls');
  var resultBannerText = document.getElementById('resultBannerText');
  var btnToggleTruth = document.getElementById('btnToggleTruth');
  var chkShowMoveNum = document.getElementById('chkShowMoveNum');

  var touchPlayingRow = document.getElementById('touchPlayingRow');
  var mobileRevealRow = document.getElementById('mobileRevealRow');
  var btnToggleTruthMobile = document.getElementById('btnToggleTruthMobile');
  var chkShowMoveNumMobile = document.getElementById('chkShowMoveNumMobile');
  var peekActiveBadge = document.getElementById('peekActiveBadge');

  // 遊戲與 UI 狀態
  var game = new GameModule.BlindGomokuGame({
    mode: MODES.PVE,
    difficulty: 'medium',
    firstPlayer: PLAYERS.P1,
    allowPeek: false
  });

  var hoverCell = null;        // 桌面滑鼠懸停預覽點
  var aimedCell = null;        // 觸控／手機端兩段式十字準星瞄準點
  var isPointerDownOnBoard = false;
  var activePointerId = null;
  var hasCoarsePointer = Boolean(
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(pointer: coarse)').matches
  );

  var isTabletopFlip = false;  // 好友面對面桌面對坐 180° 自動轉向
  var isAiThinking = false;
  var aiTimerId = null;
  var isTruthRevealed = false;
  var isPeeking = false;
  var peekTimerId = null;

  var boardMetrics = {
    logicalSize: 680,
    padding: 40,
    cellSize: (680 - 80) / 14
  };

  function isMobileViewport() {
    return window.innerWidth <= 900;
  }

  function isTwoStepAimMode(pointerType) {
    if (pointerType === 'touch' || pointerType === 'pen') return true;
    if (isMobileViewport() || hasCoarsePointer) return true;
    return false;
  }

  function syncTouchBodyClass() {
    var enabled = isMobileViewport() || hasCoarsePointer;
    document.body.classList.toggle('touch-aim-enabled', enabled);

    var isStandalone = Boolean(
      (window.navigator && window.navigator.standalone === true) ||
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
    );
    document.body.classList.toggle('ios-standalone', isStandalone);
  }

  function formatCoord(row, col) {
    return String.fromCharCode(65 + col) + String(row + 1);
  }

  /**
   * 初始化 7 色寶石選色盤按鈕
   */
  function renderColorDock() {
    colorDock.innerHTML = '';
    COLORS.forEach(function (c, idx) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-btn' + (game.selectedColorId === c.id ? ' selected' : '');
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', game.selectedColorId === c.id ? 'true' : 'false');
      btn.setAttribute('data-color-id', String(c.id));
      btn.style.setProperty('--piece-hex', c.hex);
      btn.style.setProperty('--piece-light', c.light);
      btn.style.setProperty('--piece-dark', c.dark);
      btn.style.setProperty('--swatch-glow', c.glow);

      btn.innerHTML =
        '<span class="color-key">' + (idx + 1) + '</span>' +
        '<span class="gem-piece" aria-hidden="true"></span>' +
        '<span class="color-name">' + c.name + '</span>';

      btn.addEventListener('click', function () {
        handleSelectColor(c.id);
      });

      colorDock.appendChild(btn);
    });
  }

  function handleSelectColor(colorId) {
    if (game.status !== 'playing' || isAiThinking) return;
    if (game.selectColor(colorId)) {
      Sound.playSelectColor(colorId);
      syncPaletteSelection();
      updateConfirmButtonUI();
      drawBoard();
    }
  }

  function syncPaletteSelection() {
    var activeColor = COLORS[game.selectedColorId] || COLORS[0];
    selectedColorNameEl.textContent = activeColor.name + ' ' + activeColor.enName;
    selectedColorNameEl.style.color = activeColor.light;

    var buttons = colorDock.querySelectorAll('.color-btn');
    buttons.forEach(function (btn) {
      var id = Number(btn.getAttribute('data-color-id'));
      var isSelected = id === game.selectedColorId;
      btn.classList.toggle('selected', isSelected);
      btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
      btn.disabled = game.status !== 'playing' || isAiThinking;
    });
  }

  /**
   * 調整高解析度 Canvas（手機一頁式模式下自動量測可用寬高撐滿最大正方形）
   */
  function resizeCanvas() {
    syncTouchBodyClass();

    if (isMobileViewport() && boardArea) {
      // 先暫縮為 10px 避免 CSS aspect-ratio: 1/1 撐開 flex 容器，以精準量測真實剩餘高度
      boardFrame.style.width = '10px';
      boardFrame.style.height = '10px';
      var areaRect = boardArea.getBoundingClientRect();
      var maxSide = Math.floor(Math.min(areaRect.width, areaRect.height, 520));
      if (maxSide > 160) {
        boardFrame.style.width = maxSide + 'px';
        boardFrame.style.height = maxSide + 'px';
      }
    } else {
      boardFrame.style.width = '';
      boardFrame.style.height = '';
    }

    var rect = canvas.getBoundingClientRect();
    var cssSize = Math.max(220, Math.floor(rect.width));
    var dpr = window.devicePixelRatio || 1;

    canvas.width = Math.floor(cssSize * dpr);
    canvas.height = Math.floor(cssSize * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var padRatio = cssSize < 400 ? 0.068 : 0.064;
    var padding = Math.round(cssSize * padRatio);
    boardMetrics.logicalSize = cssSize;
    boardMetrics.padding = padding;
    boardMetrics.cellSize = (cssSize - padding * 2) / (game.size - 1);

    drawBoard();
  }

  function cellToPixel(row, col) {
    return {
      x: boardMetrics.padding + col * boardMetrics.cellSize,
      y: boardMetrics.padding + row * boardMetrics.cellSize
    };
  }

  /**
   * 將螢幕點擊／觸控滑動座標轉換為棋盤格子
   * @param {boolean} clampToBoard 觸控拖曳時允許吸附至邊緣最近格，提升拇指操控順暢度
   */
  function clientToCell(clientX, clientY, clampToBoard) {
    var rect = canvas.getBoundingClientRect();
    var x = clientX - rect.left;
    var y = clientY - rect.top;

    var colFloat = (x - boardMetrics.padding) / boardMetrics.cellSize;
    var rowFloat = (y - boardMetrics.padding) / boardMetrics.cellSize;
    var col = Math.round(colFloat);
    var row = Math.round(rowFloat);

    if (clampToBoard) {
      row = Math.max(0, Math.min(game.size - 1, row));
      col = Math.max(0, Math.min(game.size - 1, col));
      return { row: row, col: col };
    }

    if (!game.isInside(row, col)) return null;

    var pt = cellToPixel(row, col);
    var dist = Math.hypot(x - pt.x, y - pt.y);
    if (dist > boardMetrics.cellSize * 0.54) return null;

    return { row: row, col: col };
  }

  /**
   * 若觸控瞄準滑過已被佔用的格子，尋找距離手指最近的可落子空位（半徑 1 格內）
   */
  function resolveAimableCell(clientX, clientY, clampToBoard) {
    var base = clientToCell(clientX, clientY, clampToBoard);
    if (!base) return null;
    if (game.isEmpty(base.row, base.col)) return base;

    // 若直接點的格子已有棋子，檢查鄰近 1 格內最接近手指的空位
    var rect = canvas.getBoundingClientRect();
    var x = clientX - rect.left;
    var y = clientY - rect.top;
    var best = null;
    var bestDist = boardMetrics.cellSize * 0.78;

    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        var nr = base.row + dr;
        var nc = base.col + dc;
        if (game.isEmpty(nr, nc)) {
          var pt = cellToPixel(nr, nc);
          var d = Math.hypot(x - pt.x, y - pt.y);
          if (d < bestDist) {
            bestDist = d;
            best = { row: nr, col: nc };
          }
        }
      }
    }
    return best;
  }

  /**
   * 繪製棋盤、十字瞄準準線、7 色寶石棋子與真相揭曉圖層
   */
  function drawBoard() {
    var size = boardMetrics.logicalSize;
    var pad = boardMetrics.padding;
    var cell = boardMetrics.cellSize;
    var n = game.size;

    ctx.clearRect(0, 0, size, size);

    // 1. 深色黑曜胡桃石板底色
    var bgGrad = ctx.createLinearGradient(0, 0, size, size);
    bgGrad.addColorStop(0, '#1e1a17');
    bgGrad.addColorStop(0.5, '#161412');
    bgGrad.addColorStop(1, '#100e0d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    // 微細內框線
    ctx.strokeStyle = 'rgba(212, 175, 99, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(5, 5, size - 10, size - 10);

    // 2. 格線
    ctx.strokeStyle = 'rgba(212, 175, 99, 0.36)';
    ctx.lineWidth = 1;

    for (var i = 0; i < n; i++) {
      var pos = pad + i * cell;

      ctx.beginPath();
      ctx.moveTo(pad, pos);
      ctx.lineTo(pad + (n - 1) * cell, pos);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(pos, pad);
      ctx.lineTo(pos, pad + (n - 1) * cell);
      ctx.stroke();
    }

    var canHumanPlace =
      game.status === 'playing' &&
      !isAiThinking &&
      (game.mode === MODES.PVP || game.currentPlayer === PLAYERS.P1);

    var activeAim = (canHumanPlace && aimedCell && game.isEmpty(aimedCell.row, aimedCell.col))
      ? aimedCell
      : null;

    // 座標文字 (A-O, 1-15)，若該行／列正被觸控十字準星鎖定則高亮金色
    var fontPx = Math.max(8.5, Math.round(cell * 0.30));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (var idx = 0; idx < n; idx++) {
      var colLabel = String.fromCharCode(65 + idx);
      var rowLabel = String(idx + 1);
      var cx = pad + idx * cell;
      var cy = pad + idx * cell;

      var isAimCol = activeAim && activeAim.col === idx;
      var isAimRow = activeAim && activeAim.row === idx;

      ctx.font = (isAimCol ? '800 ' : '600 ') + fontPx + 'px ui-monospace, SFMono-Regular, Menlo, sans-serif';
      ctx.fillStyle = isAimCol ? '#fff3c4' : 'rgba(212, 175, 99, 0.56)';
      ctx.fillText(colLabel, cx, pad * 0.42);

      ctx.font = (isAimRow ? '800 ' : '600 ') + fontPx + 'px ui-monospace, SFMono-Regular, Menlo, sans-serif';
      ctx.fillStyle = isAimRow ? '#fff3c4' : 'rgba(212, 175, 99, 0.56)';
      ctx.fillText(rowLabel, pad * 0.38, cy);
    }

    // 3. 星位與天元 (3, 7, 11)
    var starIndices = [3, 7, 11];
    ctx.fillStyle = '#d4af63';
    for (var sr = 0; sr < starIndices.length; sr++) {
      for (var sc = 0; sc < starIndices.length; sc++) {
        var spt = cellToPixel(starIndices[sr], starIndices[sc]);
        ctx.beginPath();
        ctx.arc(spt.x, spt.y, Math.max(2.2, cell * 0.085), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4A. 觸控兩段式瞄準：全幅金色十字準線 + 半透明預覽寶石 + 鎖定外框（手指遮擋也能從全幅準線精準看清座標！）
    if (activeAim) {
      var aimPt = cellToPixel(activeAim.row, activeAim.col);
      var aimColor = COLORS[game.selectedColorId] || COLORS[0];

      ctx.save();
      ctx.strokeStyle = 'rgba(242, 213, 143, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);

      // 全幅橫準線
      ctx.beginPath();
      ctx.moveTo(pad, aimPt.y);
      ctx.lineTo(pad + (n - 1) * cell, aimPt.y);
      ctx.stroke();

      // 全幅縱準線
      ctx.beginPath();
      ctx.moveTo(aimPt.x, pad);
      ctx.lineTo(aimPt.x, pad + (n - 1) * cell);
      ctx.stroke();
      ctx.restore();

      // 半透明預覽棋子
      drawGemStone(aimPt.x, aimPt.y, cell * 0.43, aimColor, 0.72);

      // 瞄準四角鎖定括號
      drawAimBrackets(aimPt.x, aimPt.y, cell * 0.50);
    } else if (canHumanPlace && hoverCell && game.isEmpty(hoverCell.row, hoverCell.col)) {
      // 4B. 桌面滑鼠懸停預覽棋子
      var hPt = cellToPixel(hoverCell.row, hoverCell.col);
      var hColor = COLORS[game.selectedColorId] || COLORS[0];
      drawGemStone(hPt.x, hPt.y, cell * 0.43, hColor, 0.42);
    }

    var showTruthNow = (game.status !== 'playing' && isTruthRevealed) || isPeeking;
    var showMoveNumbers = game.status !== 'playing' && isTruthRevealed && chkShowMoveNum.checked;

    // 5. 繪製棋盤上所有已落下的棋子
    var pieceRadius = cell * 0.44;
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var piece = game.grid[r][c];
        if (!piece) continue;

        var pt = cellToPixel(r, c);
        var colorObj = COLORS[piece.colorId] || COLORS[0];
        drawGemStone(pt.x, pt.y, pieceRadius, colorObj, 1);

        if (showTruthNow) {
          drawTruthBadge(pt.x, pt.y, pieceRadius, piece, showMoveNumbers);
        }
      }
    }

    // 6. 標示最後一手位置
    var lastMove = game.getLastMove();
    if (lastMove) {
      var lPt = cellToPixel(lastMove.row, lastMove.col);
      drawLastMoveMarker(lPt.x, lPt.y, pieceRadius);
    }

    // 7. 繪製獲勝五連線金色光束
    if (game.status === 'won' && game.winningCells.length >= 2 && isTruthRevealed) {
      var firstWin = game.winningCells[0];
      var lastWin = game.winningCells[game.winningCells.length - 1];
      var pStart = cellToPixel(firstWin.row, firstWin.col);
      var pEnd = cellToPixel(lastWin.row, lastWin.col);

      ctx.save();
      ctx.strokeStyle = '#fff3c4';
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 14;
      ctx.lineWidth = Math.max(3, cell * 0.11);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pStart.x, pStart.y);
      ctx.lineTo(pEnd.x, pEnd.y);
      ctx.stroke();

      game.winningCells.forEach(function (wc) {
        var wPt = cellToPixel(wc.row, wc.col);
        ctx.beginPath();
        ctx.arc(wPt.x, wPt.y, pieceRadius + 2.2, 0, Math.PI * 2);
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#fde68a';
        ctx.stroke();
      });
      ctx.restore();
    }
  }

  /**
   * 繪製觸控瞄準四角準星括號
   */
  function drawAimBrackets(x, y, halfBox) {
    var len = Math.max(4, halfBox * 0.45);
    ctx.save();
    ctx.strokeStyle = '#fff3c4';
    ctx.shadowColor = 'rgba(242, 213, 143, 0.9)';
    ctx.shadowBlur = 6;
    ctx.lineWidth = 2;

    // 左上
    ctx.beginPath();
    ctx.moveTo(x - halfBox, y - halfBox + len);
    ctx.lineTo(x - halfBox, y - halfBox);
    ctx.lineTo(x - halfBox + len, y - halfBox);
    ctx.stroke();

    // 右上
    ctx.beginPath();
    ctx.moveTo(x + halfBox - len, y - halfBox);
    ctx.lineTo(x + halfBox, y - halfBox);
    ctx.lineTo(x + halfBox, y - halfBox + len);
    ctx.stroke();

    // 左下
    ctx.beginPath();
    ctx.moveTo(x - halfBox, y + halfBox - len);
    ctx.lineTo(x - halfBox, y + halfBox);
    ctx.lineTo(x - halfBox + len, y + halfBox);
    ctx.stroke();

    // 右下
    ctx.beginPath();
    ctx.moveTo(x + halfBox - len, y + halfBox);
    ctx.lineTo(x + halfBox, y + halfBox);
    ctx.lineTo(x + halfBox, y + halfBox - len);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * 繪製單顆 3D 寶石質感棋子
   */
  function drawGemStone(x, y, radius, colorObj, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = radius * 0.45;
    ctx.shadowOffsetX = radius * 0.08;
    ctx.shadowOffsetY = radius * 0.18;

    var grad = ctx.createRadialGradient(
      x - radius * 0.32,
      y - radius * 0.32,
      radius * 0.08,
      x,
      y,
      radius
    );
    grad.addColorStop(0, colorObj.light);
    grad.addColorStop(0.52, colorObj.hex);
    grad.addColorStop(1, colorObj.dark);

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.beginPath();
    ctx.ellipse(
      x - radius * 0.24,
      y - radius * 0.28,
      radius * 0.32,
      radius * 0.18,
      -Math.PI / 5,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, radius - 0.5, 0, Math.PI * 2);
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.stroke();

    ctx.restore();
  }

  function drawLastMoveMarker(x, y, radius) {
    ctx.save();
    var r = radius + 2.8;
    ctx.strokeStyle = '#fde68a';
    ctx.shadowColor = 'rgba(253, 230, 138, 0.85)';
    ctx.shadowBlur = 7;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawTruthBadge(x, y, radius, piece, showMoveNum) {
    ctx.save();
    var isP1 = piece.owner === PLAYERS.P1;
    var label = isP1 ? 'P1' : (game.mode === MODES.PVE ? 'AI' : 'P2');

    var badgeR = radius * 0.66;
    ctx.beginPath();
    ctx.arc(x, y, badgeR, 0, Math.PI * 2);
    ctx.fillStyle = isP1 ? 'rgba(12, 14, 22, 0.88)' : 'rgba(255, 248, 248, 0.93)';
    ctx.fill();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isP1 ? '#f2d58f' : '#111827';
    ctx.stroke();

    ctx.fillStyle = isP1 ? '#f2d58f' : '#be123c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (showMoveNum) {
      ctx.font = '800 ' + Math.max(7.5, Math.round(radius * 0.46)) + 'px system-ui, sans-serif';
      ctx.fillText(label, x, y - radius * 0.16);
      ctx.font = '600 ' + Math.max(6.5, Math.round(radius * 0.36)) + 'px ui-monospace, monospace';
      ctx.fillText('#' + piece.moveNumber, x, y + radius * 0.25);
    } else {
      ctx.font = '800 ' + Math.max(8, Math.round(radius * 0.56)) + 'px system-ui, sans-serif';
      ctx.fillText(label, x, y + 0.5);
    }

    ctx.restore();
  }

  /**
   * 更新觸控兩段式「確認落子」按鈕文字與脈動狀態
   */
  function updateConfirmButtonUI() {
    var canHumanPlace =
      game.status === 'playing' &&
      !isAiThinking &&
      (game.mode === MODES.PVP || game.currentPlayer === PLAYERS.P1);

    if (!canHumanPlace) {
      btnConfirmMove.disabled = true;
      btnConfirmMove.classList.remove('ready-pulse');
      btnConfirmMove.textContent = isAiThinking ? '電腦 AI 思考落子中...' : '等待開局';
      paletteStepTag.textContent = 'STEP 1';
      return;
    }

    if (aimedCell && game.isEmpty(aimedCell.row, aimedCell.col)) {
      var coordStr = formatCoord(aimedCell.row, aimedCell.col);
      var cObj = COLORS[game.selectedColorId] || COLORS[0];
      btnConfirmMove.disabled = false;
      btnConfirmMove.classList.add('ready-pulse');
      btnConfirmMove.textContent = '✓ 確認落子：' + coordStr + '（' + cObj.name + '）';
      paletteStepTag.textContent = 'STEP 2';
    } else {
      btnConfirmMove.disabled = true;
      btnConfirmMove.classList.remove('ready-pulse');
      btnConfirmMove.textContent = '點選或滑動棋盤瞄準落點';
      paletteStepTag.textContent = 'STEP 1';
    }
  }

  /**
   * 更新桌面對坐 180° 自動轉向狀態
   */
  function syncTabletopOrientation() {
    var shouldFlip =
      game.mode === MODES.PVP &&
      isTabletopFlip &&
      game.status === 'playing' &&
      game.currentPlayer === PLAYERS.P2;

    paletteBar.classList.toggle('facing-opposite', shouldFlip);
    if (mobileHud) {
      mobileHud.classList.toggle('facing-opposite', shouldFlip);
    }
  }

  /**
   * 同步更新桌面版與手機一頁式狀態面板
   */
  function updateStatusUI() {
    var moveText = '第 ' + game.moveHistory.length + ' 手';
    moveCounterEl.textContent = moveText;
    mobileMoveCounter.textContent = moveText;

    syncPaletteSelection();
    syncTabletopOrientation();

    // 更新電腦跟色監控（桌面與手機 HUD 同步）
    if (game.mode === MODES.PVE) {
      computerColorBox.classList.remove('hidden');
      mobileFollowPill.classList.remove('hidden');
      if (game.lastPlayerColorId !== null) {
        var lockedColor = COLORS[game.lastPlayerColorId];
        var gradBg = 'radial-gradient(circle at 30% 30%, ' + lockedColor.light + ', ' + lockedColor.hex + ')';

        computerFollowSwatch.classList.remove('empty');
        computerFollowSwatch.style.background = gradBg;
        computerFollowText.innerHTML = '已鎖定跟隨：<strong>' + lockedColor.name + ' ' + lockedColor.enName + '</strong>';

        mobileFollowSwatch.classList.remove('empty');
        mobileFollowSwatch.style.background = gradBg;
        mobileFollowName.textContent = lockedColor.name;
      } else {
        computerFollowSwatch.classList.add('empty');
        computerFollowSwatch.style.background = 'transparent';
        computerFollowText.textContent = '等待你落下第一手後鎖定跟色';

        mobileFollowSwatch.classList.add('empty');
        mobileFollowSwatch.style.background = 'transparent';
        mobileFollowName.textContent = '待定';
      }
    } else {
      computerColorBox.classList.add('hidden');
      mobileFollowPill.classList.add('hidden');
    }

    // 更新選色盤提示詞
    if (game.status === 'playing') {
      if (game.mode === MODES.PVP) {
        var pName = game.currentPlayer === PLAYERS.P1 ? '玩家 1' : '玩家 2';
        palettePromptEl.textContent = '【' + pName + '】先選棋子顏色，再瞄準落子';
      } else {
        palettePromptEl.textContent = '選擇本手顏色（電腦下一手將複製同色）';
      }
    } else {
      palettePromptEl.textContent = '對局結束 — 可切換「陣營真相 / 盲棋原貌」復盤';
    }

    // 更新回合卡片與手機 HUD 橫幅
    turnCardEl.classList.remove('p2-turn', 'game-ended');
    mobileHud.classList.remove('p2-turn', 'game-ended');
    mobileTurnDot.classList.remove('p2-dot');

    if (game.status === 'playing') {
      revealControls.classList.add('hidden');
      touchPlayingRow.classList.remove('hidden');
      mobileRevealRow.classList.add('hidden');

      if (game.mode === MODES.PVE) {
        if (game.currentPlayer === PLAYERS.P1) {
          turnTitleEl.textContent = '輪到你落子（玩家 P1）';
          turnSubtitleEl.textContent = '挑選 7 色棋子之一，再於棋盤落子';
          mobileTurnText.textContent = '輪到你落子（玩家 P1）';
        } else {
          turnCardEl.classList.add('p2-turn');
          mobileHud.classList.add('p2-turn');
          mobileTurnDot.classList.add('p2-dot');
          var aiColorSuffix = game.lastPlayerColorId !== null
            ? '（複製' + COLORS[game.lastPlayerColorId].name + '）'
            : '';
          turnTitleEl.textContent = '電腦 AI 思考中...';
          turnSubtitleEl.textContent = '電腦正在推演棋路' + aiColorSuffix;
          mobileTurnText.textContent = '電腦 AI 思考中' + aiColorSuffix;
        }
      } else {
        if (game.currentPlayer === PLAYERS.P1) {
          turnTitleEl.textContent = '玩家 1 回合（P1）';
          turnSubtitleEl.textContent = '落子前可隨時更換棋子顏色';
          mobileTurnText.textContent = '玩家 1 回合（P1）';
        } else {
          turnCardEl.classList.add('p2-turn');
          mobileHud.classList.add('p2-turn');
          mobileTurnDot.classList.add('p2-dot');
          turnTitleEl.textContent = '玩家 2 回合（P2）';
          turnSubtitleEl.textContent = '落子前可隨時更換棋子顏色';
          mobileTurnText.textContent = '玩家 2 回合（P2）';
        }
      }
    } else {
      turnCardEl.classList.add('game-ended');
      mobileHud.classList.add('game-ended');
      revealControls.classList.remove('hidden');

      if (isMobileViewport() || hasCoarsePointer) {
        touchPlayingRow.classList.add('hidden');
        mobileRevealRow.classList.remove('hidden');
      }

      var winMsg = '';
      if (game.status === 'draw') {
        winMsg = '棋盤已滿 — 雙方和局！';
        turnSubtitleEl.textContent = '225 手激戰無人連成五子，全盤陣營已揭曉';
      } else if (game.status === 'surrendered') {
        winMsg = game.mode === MODES.PVE
          ? '已投降 — 電腦 AI 獲勝'
          : (game.winner === PLAYERS.P1 ? '玩家 1' : '玩家 2') + ' 獲勝（對手投降）';
        turnSubtitleEl.textContent = '全盤棋子真實陣營與手數已揭曉';
      } else {
        winMsg = game.mode === MODES.PVE
          ? (game.winner === PLAYERS.P1 ? '恭喜破局！你擊敗了電腦 AI！' : '電腦 AI 達成五連線獲勝！')
          : (game.winner === PLAYERS.P1 ? '玩家 1（P1）' : '玩家 2（P2）') + ' 五連線獲勝！';
        turnSubtitleEl.textContent = '五連線真實陣營已於棋盤高亮揭曉';
      }

      turnTitleEl.textContent = winMsg;
      mobileTurnText.textContent = winMsg;
      resultBannerText.textContent = winMsg;

      btnToggleTruth.textContent = isTruthRevealed
        ? '切換視角：陣營真相揭曉中（點擊看盲棋原貌）'
        : '切換視角：盲棋偽裝原貌（點擊看陣營真相）';
      btnToggleTruthMobile.textContent = isTruthRevealed
        ? '視角：陣營真相（點此看原貌）'
        : '視角：盲棋原貌（點此看真相）';
    }

    // 同步按鈕可用狀態
    var canUndo = false;
    if (game.status === 'playing' && !isAiThinking && game.moveHistory.length > 0) {
      if (game.mode === MODES.PVP) {
        canUndo = true;
      } else {
        canUndo = game.currentPlayer === PLAYERS.P1 && game.moveHistory.some(function (m) {
          return m.owner === PLAYERS.P1;
        });
      }
    }
    btnUndo.disabled = !canUndo;
    btnUndoMobile.disabled = !canUndo;

    var canSurrender = game.status === 'playing' && !isAiThinking && game.moveHistory.length > 0;
    btnSurrender.disabled = !canSurrender;
    btnSurrenderMobile.disabled = !canSurrender;

    // 記憶窺視按鈕同步
    if (game.allowPeek) {
      btnPeek.classList.remove('hidden');
      btnPeekMobile.classList.remove('hidden');
      var targetPlayer = game.mode === MODES.PVE ? PLAYERS.P1 : game.currentPlayer;
      var left = game.peeksRemaining[targetPlayer] || 0;
      var whoPrefix = game.mode === MODES.PVP ? (targetPlayer === PLAYERS.P1 ? 'P1 ' : 'P2 ') : '';
      var peekDisabled =
        game.status !== 'playing' ||
        isAiThinking ||
        isPeeking ||
        left <= 0 ||
        game.moveHistory.length === 0;

      btnPeek.textContent = whoPrefix + '記憶窺視 (' + left + ')';
      btnPeek.disabled = peekDisabled;
      btnPeekMobile.textContent = '窺視(' + left + ')';
      btnPeekMobile.disabled = peekDisabled;
    } else {
      btnPeek.classList.add('hidden');
      btnPeekMobile.classList.add('hidden');
    }

    updateConfirmButtonUI();
  }

  /**
   * 正式提交落子（由桌面滑鼠單擊，或觸控「確認落子」按鈕觸發）
   */
  function commitMove(row, col) {
    if (game.status !== 'playing' || isAiThinking) return;
    if (game.mode === MODES.PVE && game.currentPlayer !== PLAYERS.P1) return;
    if (!game.isEmpty(row, col)) return;

    var res = game.placePiece(row, col, game.selectedColorId);
    if (!res.ok) return;

    aimedCell = null;
    hoverCell = null;
    Sound.playPlace(false);

    if (res.status === 'won' || res.status === 'draw') {
      isTruthRevealed = true;
      Sound.playWin(game.mode === MODES.PVP ? true : res.winner === PLAYERS.P1);
      updateStatusUI();
      resizeCanvas();
      return;
    }

    updateStatusUI();
    drawBoard();

    if (game.mode === MODES.PVE && game.currentPlayer === PLAYERS.P2) {
      triggerComputerTurn();
    }
  }

  /**
   * 觸發電腦 AI 思考與自動跟色落子
   */
  function triggerComputerTurn() {
    if (game.status !== 'playing' || game.mode !== MODES.PVE || game.currentPlayer !== PLAYERS.P2) {
      return;
    }

    isAiThinking = true;
    aimedCell = null;
    updateStatusUI();

    clearTimeout(aiTimerId);
    aiTimerId = setTimeout(function () {
      isAiThinking = false;
      if (game.status !== 'playing') return;

      var ownerMatrix = game.getOwnerMatrix();
      var aiMove = AI.chooseMove(ownerMatrix, game.difficulty, PLAYERS.P2, PLAYERS.P1);
      if (!aiMove) return;

      var res = game.placePiece(aiMove.row, aiMove.col);
      if (!res.ok) return;

      Sound.playPlace(true);

      if (res.status === 'won' || res.status === 'draw') {
        isTruthRevealed = true;
        Sound.playWin(res.winner === PLAYERS.P1);
      }

      updateStatusUI();
      resizeCanvas();
    }, 360);
  }

  function startNewGame() {
    clearTimeout(aiTimerId);
    clearTimeout(peekTimerId);
    isAiThinking = false;
    isPeeking = false;
    isTruthRevealed = false;
    aimedCell = null;
    hoverCell = null;
    peekActiveBadge.classList.add('hidden');

    game.reset();
    renderColorDock();
    updateStatusUI();
    resizeCanvas();

    if (game.mode === MODES.PVE && game.currentPlayer === PLAYERS.P2) {
      triggerComputerTurn();
    }
  }

  function openSettingsDrawer() {
    settingsDrawer.classList.add('drawer-open');
    drawerBackdrop.classList.remove('hidden');
  }

  function closeSettingsDrawer() {
    settingsDrawer.classList.remove('drawer-open');
    drawerBackdrop.classList.add('hidden');
  }

  function triggerUndo() {
    if (game.undo()) {
      aimedCell = null;
      updateStatusUI();
      drawBoard();
    }
  }

  function triggerPeek() {
    var target = game.mode === MODES.PVE ? PLAYERS.P1 : game.currentPlayer;
    if (!game.consumePeek(target)) return;

    isPeeking = true;
    peekActiveBadge.classList.remove('hidden');
    updateStatusUI();
    drawBoard();

    clearTimeout(peekTimerId);
    peekTimerId = setTimeout(function () {
      isPeeking = false;
      peekActiveBadge.classList.add('hidden');
      updateStatusUI();
      drawBoard();
    }, 1500);
  }

  function triggerSurrender() {
    if (game.surrender()) {
      aimedCell = null;
      isTruthRevealed = true;
      Sound.playWin(false);
      updateStatusUI();
      resizeCanvas();
    }
  }

  function toggleSoundAll() {
    var muted = Sound.toggleMute();
    var label = muted ? '音效：關' : '音效：開';
    btnSound.textContent = label;
    btnSoundMobile.textContent = label;
  }

  function toggleTruthView() {
    isTruthRevealed = !isTruthRevealed;
    updateStatusUI();
    drawBoard();
  }

  /**
   * 更新觸控十字準星瞄準座標
   */
  function updateAimFromPointer(clientX, clientY, clampToBoard) {
    if (game.status !== 'playing' || isAiThinking) return;
    if (game.mode === MODES.PVE && game.currentPlayer !== PLAYERS.P1) return;

    var candidate = resolveAimableCell(clientX, clientY, clampToBoard);
    if (!candidate) return;

    var changed = !aimedCell || aimedCell.row !== candidate.row || aimedCell.col !== candidate.col;
    if (changed) {
      aimedCell = candidate;
      Sound.playTick();
      updateConfirmButtonUI();
      drawBoard();
    }
  }

  /**
   * 綁定棋盤 Pointer 事件（同時支援 iPhone 觸控點選／滑動移準星 ＆ 桌面滑鼠單擊落子）
   */
  function bindBoardPointerEvents() {
    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;

      if (isTwoStepAimMode(e.pointerType)) {
        hasCoarsePointer = hasCoarsePointer || e.pointerType === 'touch';
        syncTouchBodyClass();
        isPointerDownOnBoard = true;
        activePointerId = e.pointerId;
        if (canvas.setPointerCapture) {
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (err) {}
        }
        updateAimFromPointer(e.clientX, e.clientY, false);
        e.preventDefault();
      } else {
        // 桌面大螢幕滑鼠單擊直接落子
        var cell = clientToCell(e.clientX, e.clientY, false);
        if (cell) {
          commitMove(cell.row, cell.col);
        }
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      if (isTwoStepAimMode(e.pointerType)) {
        if (!isPointerDownOnBoard || (activePointerId !== null && e.pointerId !== activePointerId)) {
          return;
        }
        updateAimFromPointer(e.clientX, e.clientY, true);
        e.preventDefault();
      } else {
        var cell = clientToCell(e.clientX, e.clientY, false);
        var changed =
          (!hoverCell && cell) ||
          (hoverCell && !cell) ||
          (hoverCell && cell && (hoverCell.row !== cell.row || hoverCell.col !== cell.col));

        if (changed) {
          hoverCell = cell;
          drawBoard();
        }
      }
    });

    function endBoardPointer(e) {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      isPointerDownOnBoard = false;
      activePointerId = null;
    }

    canvas.addEventListener('pointerup', endBoardPointer);
    canvas.addEventListener('pointercancel', endBoardPointer);

    canvas.addEventListener('pointerleave', function (e) {
      if (!isTwoStepAimMode(e.pointerType) && hoverCell) {
        hoverCell = null;
        drawBoard();
      }
    });
  }

  /**
   * 綁定所有 UI 控制項事件
   */
  function bindEvents() {
    bindBoardPointerEvents();

    // 觸控兩段式「確認落子」按鈕
    btnConfirmMove.addEventListener('click', function () {
      if (aimedCell && game.isEmpty(aimedCell.row, aimedCell.col)) {
        commitMove(aimedCell.row, aimedCell.col);
      }
    });

    // 鍵盤數字鍵 1~7 快速選色、Enter 確認瞄準落子
    window.addEventListener('keydown', function (e) {
      if (!rulesModal.classList.contains('hidden')) {
        if (e.key === 'Escape') rulesModal.classList.add('hidden');
        return;
      }
      var num = parseInt(e.key, 10);
      if (num >= 1 && num <= 7) {
        handleSelectColor(num - 1);
      } else if (e.key === 'Enter' && aimedCell && game.isEmpty(aimedCell.row, aimedCell.col)) {
        commitMove(aimedCell.row, aimedCell.col);
      }
    });

    // 手機端設定抽屜開關
    btnOpenSettings.addEventListener('click', openSettingsDrawer);
    btnCloseSettings.addEventListener('click', closeSettingsDrawer);
    btnDoneSettings.addEventListener('click', closeSettingsDrawer);
    drawerBackdrop.addEventListener('click', closeSettingsDrawer);

    // 對戰模式切換（PVE vs PVP）
    modeButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var newMode = btn.getAttribute('data-mode');
        if (newMode === game.mode) return;

        modeButtons.forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });

        pveSettingsBlock.classList.toggle('hidden', newMode !== MODES.PVE);
        pvpSettingsBlock.classList.toggle('hidden', newMode !== MODES.PVP);

        game.configure({
          mode: newMode,
          firstPlayer: newMode === MODES.PVP ? PLAYERS.P1 : game.firstPlayer
        });
        startNewGame();
      });
    });

    // 電腦難度切換
    diffButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var diff = btn.getAttribute('data-difficulty');
        if (diff === game.difficulty) return;

        diffButtons.forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });

        difficultyDescEl.textContent = DIFFICULTY_DESCRIPTIONS[diff] || '';
        game.configure({ difficulty: diff });
        startNewGame();
      });
    });

    // 先後手切換
    firstButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var fp = Number(btn.getAttribute('data-first'));
        if (fp === game.firstPlayer) return;

        firstButtons.forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });

        game.configure({ firstPlayer: fp });
        startNewGame();
      });
    });

    // 桌面對坐 180° 自動轉向開關
    toggleTabletopFlip.addEventListener('change', function () {
      isTabletopFlip = toggleTabletopFlip.checked;
      syncTabletopOrientation();
    });

    // 記憶窺視輔助開關
    toggleAllowPeek.addEventListener('change', function () {
      game.configure({ allowPeek: toggleAllowPeek.checked });
      startNewGame();
    });

    // 悔棋、窺視、投降（桌面與手機按鈕綁定同一套處理器）
    btnUndo.addEventListener('click', triggerUndo);
    btnUndoMobile.addEventListener('click', triggerUndo);
    btnPeek.addEventListener('click', triggerPeek);
    btnPeekMobile.addEventListener('click', triggerPeek);
    btnSurrender.addEventListener('click', triggerSurrender);
    btnSurrenderMobile.addEventListener('click', triggerSurrender);

    // 賽後真相視角與手數顯示雙向同步
    btnToggleTruth.addEventListener('click', toggleTruthView);
    btnToggleTruthMobile.addEventListener('click', toggleTruthView);

    chkShowMoveNum.addEventListener('change', function () {
      chkShowMoveNumMobile.checked = chkShowMoveNum.checked;
      drawBoard();
    });
    chkShowMoveNumMobile.addEventListener('change', function () {
      chkShowMoveNum.checked = chkShowMoveNumMobile.checked;
      drawBoard();
    });

    // 重新開局
    btnNewGameTop.addEventListener('click', startNewGame);
    btnPlayAgainMobile.addEventListener('click', startNewGame);

    // 音效開關
    btnSound.addEventListener('click', toggleSoundAll);
    btnSoundMobile.addEventListener('click', toggleSoundAll);

    // 規則彈窗
    btnRules.addEventListener('click', function () {
      rulesModal.classList.remove('hidden');
    });
    btnCloseRules.addEventListener('click', function () {
      rulesModal.classList.add('hidden');
    });
    btnGotItRules.addEventListener('click', function () {
      rulesModal.classList.add('hidden');
    });
    rulesModal.addEventListener('click', function (e) {
      if (e.target === rulesModal) {
        rulesModal.classList.add('hidden');
      }
    });

    // 視窗尺寸與手機旋轉自適應
    window.addEventListener('resize', resizeCanvas);
  }

  /**
   * 註冊 PWA Service Worker（支援 iPhone 加入主畫面與離線遊玩）
   */
  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  }

  // 啟動初始化
  renderColorDock();
  bindEvents();
  updateStatusUI();
  resizeCanvas();
  registerServiceWorker();
})();
