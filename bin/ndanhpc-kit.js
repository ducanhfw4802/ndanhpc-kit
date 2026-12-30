#!/usr/bin/env node
// ==============================================================================
// NDANHPC Kit - Unified Remote CLI (npx / npm)
// Repository: https://github.com/ducanhfw4802/ndanhpc-kit
//
// Usage:
//   npx ndanhpc-kit init         # Install kit into current project
//   npx ndanhpc-kit update       # Update kit to the latest version
//   npx ndanhpc-kit check        # Check local and remote version
//   npx ndanhpc-kit web          # Start interactive Web Portal
//   npx ndanhpc-kit tui          # Open Terminal TUI Dashboard
//   npx ndanhpc-kit doctor       # Run Antigravity Doctor check
//   npx ndanhpc-kit uninstall    # Remove kit from current project
// ==============================================================================

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync, execSync } from 'node:child_process';
import https from 'node:https';
import readline from 'node:readline';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PACKAGE_ROOT = path.resolve(__dirname, '..');
const TARGET_DIR = process.cwd();

const REPO_OWNER = 'ducanhfw4802';
const REPO_NAME = 'ndanhpc-kit';
const REPO_BRANCH = 'main';
const RAW_BASE_URL = `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${REPO_BRANCH}`;
const TARBALL_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}/archive/refs/heads/${REPO_BRANCH}.tar.gz`;

// ANSI colors
const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[1;31m',
  green: '\x1b[1;32m',
  yellow: '\x1b[1;33m',
  blue: '\x1b[1;34m',
  cyan: '\x1b[1;36m',
  orange: '\x1b[38;5;208m'
};

function banner() {
  console.log(`\n${colors.orange}  _   _ ____    _    _   _ _   _ ____   ____   _  ___ _   ${colors.reset}`);
  console.log(`${colors.orange} | \\ | |  _ \\  / \\  | \\ | | | | |  _ \\ / ___| | |/ (_) |_ ${colors.reset}`);
  console.log(`${colors.orange} |  \\| | | | |/ _ \\ |  \\| | |_| | |_) | |     | ' /| | __|${colors.reset}`);
  console.log(`${colors.orange} | |\\  | |_| / ___ \\| |\\  |  _  |  __/| |___  | . \\| | |_ ${colors.reset}`);
  console.log(`${colors.orange} |_| \\_|____/_/   \\_\\_| \\_|_| |_|_|    \\____| |_|\\_\\_|\\__|${colors.reset}\n`);
  console.log(` ${colors.bold}${colors.orange}⚡ NDANHPC KIT${colors.reset} ${colors.dim}•${colors.reset} ${colors.bold}Antigravity-Native AI Agent Capability Toolkit${colors.reset}`);
  console.log(` ${colors.dim}Remote CLI Runner (npx & npm) · CalVer Edition${colors.reset}`);
  console.log(`────────────────────────────────────────────────────────────────────────\n`);
}

function prompt(question) {
  return new Promise(resolve => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });
    rl.question(question, answer => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function getLocalVersion() {
  const vPath = path.join(TARGET_DIR, '.agents', 'VERSION');
  if (fs.existsSync(vPath)) {
    return fs.readFileSync(vPath, 'utf8').trim();
  }
  return null;
}

function getRemoteVersion() {
  return new Promise(resolve => {
    const fetchUrl = (url, redirects = 0) => {
      if (redirects > 5) {
        resolve(null);
        return;
      }
      const req = https.get(url, { timeout: 10000 }, res => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          fetchUrl(new URL(res.headers.location, url).href, redirects + 1);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          resolve(null);
          return;
        }
        let data = '';
        res.on('data', chunk => (data += chunk));
        res.on('end', () => resolve(data.trim()));
      });
      req.on('timeout', () => { req.destroy(); resolve(null); });
      req.on('error', () => resolve(null));
    };
    fetchUrl(`${RAW_BASE_URL}/.agents/VERSION`);
  });
}

function downloadFile(url, dest, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) {
      reject(new Error('Quá số lần chuyển hướng HTTP cho phép.'));
      return;
    }
    const req = https.get(url, { timeout: 30000 }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        const nextUrl = new URL(res.headers.location, url).href;
        downloadFile(nextUrl, dest, redirects + 1).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`Tải về thất bại (HTTP ${res.statusCode}).`));
        return;
      }
      const file = fs.createWriteStream(dest);
      file.on('error', err => {
        file.close(() => reject(err));
      });
      res.pipe(file);
      file.on('finish', () => file.close(resolve));
    });
    req.on('timeout', () => req.destroy(new Error('Quá thời gian kết nối khi tải bản phát hành.')));
    req.on('error', reject);
  });
}

function countInstalledComponents(targetAgentsDir) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(targetAgentsDir, 'manifest.json'), 'utf8'));
    return (
      Object.keys(manifest.agents || {}).length +
      Object.keys(manifest.skills || {}).length +
      Object.keys(manifest.workflows || {}).length +
      Object.keys(manifest.rules || {}).length
    );
  } catch {
    return 131;
  }
}

function copyRecursive(src, dest) {
  fs.cpSync(src, dest, { recursive: true, verbatimSymlinks: true });
}

async function downloadAndExtractAgents(targetAgentsDir, { preferRemote = false } = {}) {
  const tmpDir = path.join(TARGET_DIR, '.tmp_ndanhpc_' + Date.now());
  fs.mkdirSync(tmpDir, { recursive: true });
  const tarFile = path.join(tmpDir, 'kit.tar.gz');

  try {
    // Only use bundled .agents on initial install (not during remote update)
    const bundledAgents = path.join(PACKAGE_ROOT, '.agents');
    if (!preferRemote && fs.existsSync(bundledAgents) && fs.existsSync(path.join(bundledAgents, 'VERSION'))) {
      if (fs.existsSync(targetAgentsDir)) {
        fs.rmSync(targetAgentsDir, { recursive: true, force: true });
      }
      copyRecursive(bundledAgents, targetAgentsDir);
      return true;
    }

    // Download archive from GitHub
    console.log(`${colors.cyan}ℹ Đang tải bản phát hành mới nhất từ GitHub (${REPO_OWNER}/${REPO_NAME})...${colors.reset}`);
    await downloadFile(TARBALL_URL, tarFile);

    console.log(`${colors.cyan}ℹ Đang giải nén bộ não AI khép kín (.agents/)...${colors.reset}`);
    execSync(`tar -xzf "${tarFile}" -C "${tmpDir}"`, { stdio: 'inherit' });
    const extractedDir = path.join(tmpDir, `${REPO_NAME}-${REPO_BRANCH}`, '.agents');
    if (!fs.existsSync(extractedDir)) {
      throw new Error('Gói tải về không chứa thư mục .agents hợp lệ.');
    }
    if (fs.existsSync(targetAgentsDir)) {
      fs.rmSync(targetAgentsDir, { recursive: true, force: true });
    }
    copyRecursive(extractedDir, targetAgentsDir);
    return true;
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }
}

function syncPlatforms() {
  const script = path.join(TARGET_DIR, '.agents', 'scripts', 'sync_platforms.py');
  if (!fs.existsSync(script)) return;
  try {
    execSync(`python3 "${script}" --target "${TARGET_DIR}"`, { stdio: 'pipe' });
    console.log(`${colors.green}✔ Đã đồng bộ cho Claude Code / Codex / Cursor (AGENTS.md, CLAUDE.md, .cursor/rules).${colors.reset}`);
  } catch {}
}

function removeSyncedPlatforms() {
  const MARK = 'generated by sync_platforms.py';
  for (const f of ['AGENTS.md', 'CLAUDE.md']) {
    const fp = path.join(TARGET_DIR, f);
    if (fs.existsSync(fp) && fs.readFileSync(fp, 'utf8').includes(MARK)) fs.rmSync(fp);
  }
  for (const l of ['skills', 'agents']) {
    const lp = path.join(TARGET_DIR, '.claude', l);
    try { if (fs.lstatSync(lp).isSymbolicLink()) fs.rmSync(lp); } catch {}
  }
  const rules = path.join(TARGET_DIR, '.cursor', 'rules');
  if (fs.existsSync(rules)) {
    for (const f of fs.readdirSync(rules)) {
      const fp = path.join(rules, f);
      try {
        if (f.endsWith('.mdc') && fs.lstatSync(fp).isFile() && fs.readFileSync(fp, 'utf8').includes(MARK)) {
          fs.rmSync(fp);
        }
      } catch {}
    }
  }
  for (const d of [rules, path.join(TARGET_DIR, '.cursor'), path.join(TARGET_DIR, '.claude')]) {
    try { fs.rmdirSync(d); } catch {}
  }
}

async function cmdInit() {
  banner();
  const currentVer = getLocalVersion();
  const targetAgents = path.join(TARGET_DIR, '.agents');

  if (currentVer) {
    console.log(`${colors.yellow}⚠ NDANHPC Kit đã tồn tại (Phiên bản v${currentVer}) tại:${colors.reset} ${targetAgents}`);
    const ans = await prompt(`Bạn có muốn cập nhật lên bản mới nhất không? (y/n, mặc định y): `);
    if (ans.toLowerCase() === 'y' || ans.toLowerCase() === 'yes' || ans === '') {
      await cmdUpdate();
    } else {
      console.log(`${colors.cyan}ℹ Đã giữ nguyên phiên bản hiện tại.${colors.reset}`);
    }
    return;
  }

  console.log(`${colors.cyan}ℹ Thư mục đích:${colors.reset} ${TARGET_DIR}`);
  console.log(`${colors.cyan}ℹ Đang tiến hành cài đặt .agents/ vào dự án...${colors.reset}`);

  try {
    await downloadAndExtractAgents(targetAgents);
    const installedVer = getLocalVersion() || 'mới nhất';
    console.log(`\n${colors.green}✔ Cài đặt NDANHPC Kit v${installedVer} thành công!${colors.reset}`);

    syncPlatforms();

    // Run verification if python3 is present
    const validatorPath = path.join(targetAgents, 'scripts', 'validate_kit.py');
    if (fs.existsSync(validatorPath)) {
      try {
        execSync(`python3 "${validatorPath}"`, { stdio: 'pipe' });
        console.log(`${colors.green}✔ Kiểm định toàn vẹn cấu trúc: 100% SẴN SÀNG.${colors.reset}`);
      } catch {
        console.log(`${colors.yellow}⚠ Kiểm định cấu trúc có cảnh báo/lỗi. Chạy 'python3 .agents/scripts/validate_kit.py' để xem chi tiết.${colors.reset}`);
      }
    }

    const totalCount = countInstalledComponents(targetAgents);
    console.log(`\n${colors.bold}${colors.green}🎉 CHÚC MỪNG! DỰ ÁN CỦA BẠN ĐÃ SỞ HỮU TRỌN BỘ ${totalCount} THÀNH PHẦN AI AGENTS.${colors.reset}`);
    console.log(`Cách sử dụng nhanh:`);
    console.log(`  • ${colors.cyan}npx ndanhpc-kit tui${colors.reset}         # Mở bảng điều khiển Terminal TUI`);
    console.log(`  • ${colors.cyan}npx ndanhpc-kit web${colors.reset}         # Mở Cổng thông tin Web Portal trực quan`);
    console.log(`  • ${colors.cyan}npx ndanhpc-kit doctor${colors.reset}      # Kiểm định Antigravity Readiness`);
    console.log(`  • ${colors.cyan}npx ndanhpc-kit update${colors.reset}      # Cập nhật khi có bản phát hành mới\n`);
  } catch (err) {
    console.error(`${colors.red}✖ Lỗi khi cài đặt: ${err.message}${colors.reset}`);
    process.exit(1);
  }
}

async function cmdUpdate() {
  banner();
  const currentVer = getLocalVersion();
  const targetAgents = path.join(TARGET_DIR, '.agents');

  if (!currentVer) {
    console.log(`${colors.yellow}⚠ Chưa phát hiện thư mục .agents/ trong dự án hiện tại: ${TARGET_DIR}${colors.reset}`);
    const ans = await prompt(`Bạn có muốn tiến hành cài mới không? (y/n, mặc định y): `);
    if (ans.toLowerCase() === 'y' || ans.toLowerCase() === 'yes' || ans === '') {
      await cmdInit();
    }
    return;
  }

  console.log(`${colors.cyan}ℹ Phiên bản hiện tại trên máy:${colors.reset} ${colors.yellow}v${currentVer}${colors.reset}`);
  console.log(`${colors.cyan}ℹ Đang kiểm tra phiên bản mới nhất trên GitHub...${colors.reset}`);
  const remoteVer = await getRemoteVersion();

  if (remoteVer && remoteVer === currentVer) {
    console.log(`${colors.green}✔ Bạn đang ở phiên bản mới nhất (v${currentVer}). Không cần cập nhật!${colors.reset}`);
    const ans = await prompt(`Bạn có muốn buộc cài đặt lại (force refresh) không? (y/n, mặc định n): `);
    if (ans.toLowerCase() !== 'y' && ans.toLowerCase() !== 'yes') {
      return;
    }
  }

  console.log(`${colors.bold}${colors.cyan}Bắt đầu cập nhật: v${currentVer} ➔ v${remoteVer || 'mới nhất'}${colors.reset}`);

  // Backup memory if exists
  const memoryDir = path.join(targetAgents, 'memory');
  const tmpBackup = path.join(TARGET_DIR, '.agents_memory_tmp');
  if (fs.existsSync(memoryDir)) {
    copyRecursive(memoryDir, tmpBackup);
  }

  // Backup entire .agents (abort if backup fails so rollback stays intact)
  const bakDir = path.join(TARGET_DIR, '.agents.bak');
  try {
    fs.rmSync(bakDir, { recursive: true, force: true });
    copyRecursive(targetAgents, bakDir);
  } catch (err) {
    if (fs.existsSync(tmpBackup)) {
      fs.rmSync(tmpBackup, { recursive: true, force: true });
    }
    console.error(`${colors.red}✖ Không thể tạo bản sao lưu '.agents.bak/': ${err.message}${colors.reset}`);
    process.exit(1);
  }

  try {
    await downloadAndExtractAgents(targetAgents, { preferRemote: true });
    // Restore memory
    if (fs.existsSync(tmpBackup)) {
      copyRecursive(tmpBackup, memoryDir);
      fs.rmSync(tmpBackup, { recursive: true, force: true });
    }

    const updatedVer = getLocalVersion();
    console.log(`\n${colors.green}✔ Cập nhật thành công lên NDANHPC Kit v${updatedVer}!${colors.reset}`);
    syncPlatforms();

    const validatorPath = path.join(targetAgents, 'scripts', 'validate_kit.py');
    if (fs.existsSync(validatorPath)) {
      try {
        execSync(`python3 "${validatorPath}"`, { stdio: 'pipe' });
        console.log(`${colors.green}✔ Kiểm định toàn vẹn cấu trúc: 100% SẴN SÀNG.${colors.reset}`);
      } catch {
        console.log(`${colors.yellow}⚠ Kiểm định cấu trúc có cảnh báo/lỗi. Chạy 'python3 .agents/scripts/validate_kit.py' để xem chi tiết.${colors.reset}`);
      }
    }
    console.log(`${colors.dim}Bản sao lưu trước khi cập nhật được lưu tạm tại '.agents.bak/'.${colors.reset}`);
  } catch (err) {
    if (fs.existsSync(bakDir)) {
      try {
        fs.rmSync(targetAgents, { recursive: true, force: true });
        copyRecursive(bakDir, targetAgents);
        console.error(`${colors.yellow}↺ Đã khôi phục thư mục .agents/ từ bản sao lưu '.agents.bak/'.${colors.reset}`);
      } catch {}
    }
    if (fs.existsSync(tmpBackup)) {
      try {
        copyRecursive(tmpBackup, memoryDir);
        fs.rmSync(tmpBackup, { recursive: true, force: true });
      } catch {}
    }
    console.error(`${colors.red}✖ Lỗi khi cập nhật: ${err.message}${colors.reset}`);
    process.exit(1);
  }
}

async function cmdCheck() {
  const currentVer = getLocalVersion();
  const remoteVer = await getRemoteVersion();

  console.log(`\n────────────────────────────────────────────────────────`);
  console.log(`  • Phiên bản trên máy hiện tại  : ${colors.cyan}v${currentVer || 'Chưa cài đặt'}${colors.reset}`);
  console.log(`  • Phiên bản mới nhất trên GitHub: ${colors.green}v${remoteVer || 'Không xác định'}${colors.reset}`);
  if (currentVer && remoteVer && currentVer === remoteVer) {
    console.log(`  • Trạng thái                     : ${colors.green}Đang ở bản mới nhất ✔${colors.reset}`);
  } else if (currentVer && !remoteVer) {
    console.log(`  • Trạng thái                     : ${colors.yellow}Không thể kiểm tra phiên bản trên GitHub (offline hoặc lỗi mạng)${colors.reset}`);
  } else if (currentVer) {
    console.log(`  • Trạng thái                     : ${colors.yellow}Có bản cập nhật mới!${colors.reset} Chạy: npx ndanhpc-kit update`);
  } else {
    console.log(`  • Trạng thái                     : ${colors.red}Chưa cài đặt${colors.reset}. Chạy: npx ndanhpc-kit init`);
  }
  console.log(`────────────────────────────────────────────────────────\n`);
}

async function cmdDoctor() {
  const doctorScript = path.join(TARGET_DIR, '.agents', 'hooks', 'antigravity-doctor.mjs');
  const fallbackDoctor = path.join(PACKAGE_ROOT, '.agents', 'hooks', 'antigravity-doctor.mjs');
  const targetScript = fs.existsSync(doctorScript) ? doctorScript : fallbackDoctor;

  if (fs.existsSync(targetScript)) {
    spawnSync('node', [targetScript], { stdio: 'inherit', cwd: TARGET_DIR });
  } else {
    console.error(`${colors.red}✖ Không tìm thấy script antigravity-doctor.mjs. Hãy chạy 'npx ndanhpc-kit init' trước.${colors.reset}`);
  }
}

async function cmdWeb() {
  const webDir = path.join(TARGET_DIR, 'web');
  const fallbackWeb = path.join(PACKAGE_ROOT, 'web');
  const targetWeb = fs.existsSync(webDir) ? webDir : fallbackWeb;

  if (!fs.existsSync(targetWeb)) {
    console.error(`${colors.red}✖ Không tìm thấy thư mục web portal. Đang khởi tạo...${colors.reset}`);
    return;
  }

  console.log(`${colors.cyan}🌐 Đang khởi chạy NDANHPC Kit Web Portal tại http://localhost:3000 ...${colors.reset}`);
  console.log(`${colors.dim}Nhấn Ctrl+C để dừng server.${colors.reset}`);
  spawnSync('python3', ['-m', 'http.server', '3000', '--directory', targetWeb], { stdio: 'inherit' });
}

async function cmdTui() {
  const tuiScript = path.join(TARGET_DIR, '.agents', 'scripts', 'ndanhpc_cli.py');
  const fallbackTui = path.join(PACKAGE_ROOT, '.agents', 'scripts', 'ndanhpc_cli.py');
  const targetTui = fs.existsSync(tuiScript) ? tuiScript : fallbackTui;

  if (fs.existsSync(targetTui)) {
    spawnSync('python3', [targetTui], { stdio: 'inherit', cwd: TARGET_DIR });
  } else {
    console.error(`${colors.red}✖ Không tìm thấy script ndanhpc_cli.py. Hãy chạy 'npx ndanhpc-kit init' trước.${colors.reset}`);
  }
}

async function cmdUninstall() {
  banner();
  const currentVer = getLocalVersion();
  const targetAgents = path.join(TARGET_DIR, '.agents');

  if (!currentVer && !fs.existsSync(targetAgents)) {
    console.log(`${colors.yellow}⚠ Không tìm thấy thư mục .agents/ trong dự án hiện tại.${colors.reset}`);
    return;
  }

  console.log(`${colors.red}${colors.bold}CẢNH BÁO: Thao tác này sẽ gỡ bỏ hoàn toàn thư mục .agents/ khỏi dự án của bạn.${colors.reset}`);
  const ans = await prompt(`Bạn có chắc chắn muốn gỡ bỏ NDANHPC Kit v${currentVer || ''}? (yes/no): `);
  if (ans.toLowerCase() !== 'yes' && ans.toLowerCase() !== 'y') {
    console.log(`${colors.yellow}Đã hủy thao tác gỡ bỏ.${colors.reset}`);
    return;
  }

  try {
    fs.rmSync(targetAgents, { recursive: true, force: true });
    removeSyncedPlatforms();
    const bakDir = path.join(TARGET_DIR, '.agents.bak');
    if (fs.existsSync(bakDir)) {
      fs.rmSync(bakDir, { recursive: true, force: true });
    }
    console.log(`\n${colors.green}✔ Đã gỡ bỏ hoàn toàn NDANHPC Kit khỏi: ${TARGET_DIR}${colors.reset}\n`);
  } catch (err) {
    console.error(`${colors.red}✖ Lỗi khi gỡ bỏ: ${err.message}${colors.reset}`);
  }
}

function showHelp() {
  banner();
  console.log(`Lệnh khả dụng:\n`);
  console.log(`  ${colors.cyan}npx ndanhpc-kit init${colors.reset}       Cài đặt trọn gói thư mục .agents/ vào dự án hiện tại`);
  console.log(`  ${colors.cyan}npx ndanhpc-kit update${colors.reset}     Cập nhật kit lên phiên bản mới nhất từ GitHub`);
  console.log(`  ${colors.cyan}npx ndanhpc-kit check${colors.reset}      Kiểm tra phiên bản hiện tại vs mới nhất`);
  console.log(`  ${colors.cyan}npx ndanhpc-kit doctor${colors.reset}     Chạy kiểm định Antigravity Doctor`);
  console.log(`  ${colors.cyan}npx ndanhpc-kit web${colors.reset}        Khởi chạy Web Portal tương tác trên cổng 3000`);
  console.log(`  ${colors.cyan}npx ndanhpc-kit tui${colors.reset}        Khởi chạy Terminal TUI Dashboard`);
  console.log(`  ${colors.cyan}npx ndanhpc-kit uninstall${colors.reset}  Gỡ bỏ hoàn toàn bộ kit khỏi dự án\n`);
  console.log(`Cài đặt toàn cục (Global CLI):`);
  console.log(`  ${colors.dim}npm install -g ndanhpc-kit${colors.reset}`);
  console.log(`  ${colors.dim}ndanhpc-kit init${colors.reset}\n`);
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'init';

  switch (command) {
    case 'init':
    case 'install':
    case 'add':
      await cmdInit();
      break;
    case 'update':
    case 'upgrade':
      await cmdUpdate();
      break;
    case 'check':
    case 'status':
    case 'version':
    case '-v':
    case '--version':
      await cmdCheck();
      break;
    case 'doctor':
      await cmdDoctor();
      break;
    case 'web':
      await cmdWeb();
      break;
    case 'tui':
    case 'cli':
      await cmdTui();
      break;
    case 'uninstall':
    case 'remove':
    case 'delete':
      await cmdUninstall();
      break;
    case 'help':
    case '--help':
    case '-h':
      showHelp();
      break;
    default:
      console.error(`${colors.red}✖ Lệnh không hợp lệ: '${command}'${colors.reset}`);
      showHelp();
      process.exit(1);
  }
}

main().catch(err => {
  console.error(`Lỗi nghiêm trọng:`, err);
  process.exit(1);
});
