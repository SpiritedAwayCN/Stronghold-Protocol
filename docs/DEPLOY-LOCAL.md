# deploy 分支补充与 Linux 升级

适用于基于上游 `8c3c6696`（0.4.2 发布后的 master）的源码部署。上游安装说明见 [DEPLOY.md](DEPLOY.md)，本页只记录本服差异和迁移步骤。**先准备新目录并验收，最后才重启**。重启会结束内存中的对局，回滚代码也无法找回对局。

## 本服差异

| 范围 | 行为 |
| --- | --- |
| 个人外观 | 沿用上游的提取、外观插件、选择器、召唤物和语音处理。玩家在「设置 → 外观插件」启用想用的时装包，再选时装。旧的 `data/local-skins.json` 不再读取。 |
| 战斗表现 | 开启官方特效后，按当前已启用的时装替换特效和挂点。缺少对应资源时沿用基础效果，召唤物使用自己的挂点。保留延迟加载后的补播、部分技能绑定、宴二技能和斯卡蒂「驭浪 WR04」的模型修复。 |
| 玩法插件 | 复用上游 Worker 池，在首战前预热。开启「作战统计」时在 Worker 内采集，统计快照只在浏览器内传递。 |
| 界面 | 「部署时收起商店」默认关闭，保留上游三档与已存偏好，兼容旧 `deployFoldsShop`。盟约简报、选秀「本局信息」复用规程的禁用分组。Q/X 跟随上游，优先选中目标，无选中时操作悬停目标。 |
| 规程商店 | 缺少主题卡面布局时，阶级与价格分列顶部，盟约图标和名称排在下方，职业图标、干员名和装备名使用深青渐变底栏与浅色图文。已加载的主题卡面沿用各自的布局。 |

默认安装的 `balance-deploy` 和 `roster-clemnt` 只支持 **第二期下半**（`act2autochess`）。`act3-balance-deploy` 同时支持 **第三期上半和下半**（`act3autochess@V3_1`、`act3autochess@V3_1_1`），只调整准备时间与多人隐秘核心解锁门槛。`act3-h2-enemy-balance` 只支持 **第三期下半**（`act3autochess@V3_1_1`），并由大厅按插件版本清单筛选。大厅初始版本按上游为第三期下半。房主切换版本时由上游按清单筛选插件。

- `balance-deploy` 调整同盟终极 15 轮休整时间、多人隐秘核心阈值（350）及六个特训敌人条目的权重（5）。明细见 [balance.json](../tools/local-plugins/balance-deploy/data/balance.json)。
- `act3-balance-deploy` 复制第二期的同盟终极准备时间调整和多人隐秘核心阈值（350），适用于第三期上半、下半，不修改出怪权重。明细见 [balance.json](../tools/local-plugins/act3-balance-deploy/data/balance.json)。
- `roster-clemnt` 将克莱门莎与流明在六阶池、自选池中的位置对调。克莱门莎侵蚀爆发叠层。乌尔比安普通 / 精锐通过原生 `SERVER_GAIN_EQUIP` 获得 1 / 2 把阿戈尔重刃，库存耗尽仍可获得，投资人重复赠送照用。没有为其他插件扩展通用赠装指令。
- `act3-h2-enemy-balance` 调整下文的锋盔骑士怪组，恢复粹影魂灵法骸权重、第三期下半相对第三期上半已变更的 15 项敌人数换算系数，以及同盟终极的旧生命倍率、移速和末轮攻速加成。注能魂灵法骸的出场区间保持上游当前设置。明细见 [balance.json](../tools/local-plugins/act3-h2-enemy-balance/data/balance.json)。
- 只使用本服玩法插件时保留本服进度与统计，仍记录内容哈希和插件身份。个人外观不影响统计，混入其他玩法插件沿用上游非官方规则。安装脚本只写缺少的文件，遇到同名文件内容不同会停下。升级时请先备份并移出旧版同名目录。

### 领袖侵蚀损伤

仅第一期上下半的领袖免疫侵蚀损伤。第二期起，最终攻势和隐秘核心的领袖累积 2000 点侵蚀损伤后触发爆发，每次永久降低 120 点防御力。克莱门莎「与海为敌」期间的攻击可触发这一效果并引导炮击。该修复由战斗引擎提供，无需启用插件。

### 第三期下半的锋盔骑士怪组

启用 `act3-h2-enemy-balance` 1.1.0 后，复苏类按独立权重 10 抽取该组。「左手」泰特斯本人的权重为 0，始终不出场。以下数量按每次抽中计算，含首领战的随从。

| 回合 | 锋盔骑士团学徒 | 沸血骑士团精锐 | 额外变异沙地兽 |
| --- | --- | --- | --- |
| 8–9 | 1 | 3 | 第 8 回合 3 只，第 9 回合 3–4 只 |
| 10–11 | 2 | 4 | 第 10 回合 3–4 只，第 11 回合 4–5 只 |
| 12–13 | 2 或 3，等概率 | 5 | 第 12 回合 4–5 只，第 13 回合 5–6 只 |
| 14–15 | 0 | 2 | 固定 4 只 |

沙地兽不占用学徒名额。第 8–13 回合的沙地兽期望数量为 `3 + 3 × (r − 8) / 7`，其中 `r` 为回合号。先取整数部分，再按小数部分的概率加 1。学徒和沙地兽分别使用对局的确定性随机数。

第 14、15 回合单人和双人首领战均不生成锋盔骑士团学徒。抽中该组时每个战场固定生成 6 名组内敌人，首领和模板中的固定敌人另计。单人标准模式第 9 回合首领战仍按第 9 回合的数量生成。

各回合先保留学徒的出场位置，再从模板剩余的地面普通、精英单位位置中均匀取样，按实际出场时间排序。沸血骑士按数量比例穿插在沙地兽之间，不限制哪种敌人先出，也不额外推迟出场。例如第 9 回合普通战抽到 4 只沙地兽时，学徒在第 2 秒进场，沙地兽在第 7、17、41、65 秒进场，沸血骑士在第 8、39、49 秒进场。

### `scasp-ali` 上的 PM2 快捷升级

当前主机的仓库在 `~/Stronghold-Protocol`，PM2 应用名为 `stronghold`。本次插件只有代码和 JSON，没有新增美术资源。推送 `origin/deploy` 后，在本机执行 `ssh scasp-ali`，再在服务器的 Bash 会话中运行：

```bash
cd ~/Stronghold-Protocol
git status --short --branch
pm2 stop stronghold
git pull --ff-only origin deploy
node tools/install-local-plugins.mjs
node tools/plugin.mjs check act3-h2-enemy-balance --strict
node --input-type=module <<'NODE'
import fs from 'node:fs';
const file = 'plugins/config.json';
const config = JSON.parse(fs.readFileSync(file, 'utf8'));
config.default = [...new Set([...(config.default || []), 'act3-h2-enemy-balance'])];
fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
NODE
pm2 restart stronghold
pm2 status stronghold
curl -fsS http://127.0.0.1:23365/healthz
```

配置更新只追加默认插件 ID，会保留服务器自己的 `allow`、`disabled` 和其他策略。若拉取、安装或严格检查失败，先修复该步再启动 PM2。插件版本清单会让大厅在第三期下半自动启用它，并在其他版本跳过。

### 从 Windows 增量同步本地提取资源

基础资源由服务器按需运行 `node tools/setup.mjs --no-local --no-scenes` 下载，下载可续传。客户端提取的 `public/assets/local/`、`data/local-assets.json`、`data/local-fx.json` 和 `plugins/local-skins*` 仍从本机传输。下面用安装在 `C:\msys64` 的 rsync 和 MSYS ssh，经现有 `scasp-ali` 配置增量同步。先在仓库根目录用 PowerShell预览，再移除 `--dry-run` 执行实际同步。命令没有 `--delete`，也不传 `plugins/config.json` 或 `.studio-key`。

```powershell
$Bash = 'C:\msys64\usr\bin\bash.exe'
$MsysHome = (& $Bash -lc 'cygpath -u "$USERPROFILE"').Trim()
$Worktree = (Get-Location).Path.Replace('\', '/')
$MsysWorktree = (& $Bash -lc "cygpath -u '$Worktree'").Trim()
$Remote = 'scasp-ali:/home/scasp/Stronghold-Protocol'
$RsyncSsh = "ssh -i $MsysHome/.ssh/id_rsa -o IdentitiesOnly=yes -F $MsysHome/.ssh/config"
$Rsync = "/usr/bin/rsync -a --checksum --info=progress2 --dry-run -e '$RsyncSsh'"

$Command = "HOME='$MsysHome' $Rsync '$MsysWorktree/public/assets/local/' '$Remote/public/assets/local/'"
& $Bash -lc $Command
if ($LASTEXITCODE) { throw '本地资源预览失败' }

$Command = "HOME='$MsysHome' $Rsync '$MsysWorktree/data/local-assets.json' '$MsysWorktree/data/local-fx.json' '$Remote/data/'"
& $Bash -lc $Command
if ($LASTEXITCODE) { throw '本地索引预览失败' }

$Command = "HOME='$MsysHome' $Rsync '$MsysWorktree/plugins/local-skins' '$MsysWorktree/plugins/local-skins-2' '$Remote/plugins/'"
& $Bash -lc $Command
if ($LASTEXITCODE) { throw '时装插件预览失败' }
```

检查预览后，把 `$Rsync` 中的 `--dry-run` 删除并重跑需要同步的命令。没有本地资源变化时不必运行这段；本次出怪插件不需要增量传输。

### 仅供本机调试的金币插件

在本机运行 `node tools/install-local-plugins.mjs --debug-gold-only` 可单独安装 `debug-gold`，已有旧版时先把旧目录移出 `plugins/` 备份。房主在房间插件列表中手动启用「调试金币」，第一至第三期上下半均支持，全房间每回合基础收入为 999，第三期单人极速模拟也适用。其他收入结算效果仍然生效。调试局按非官方玩法处理。下面的部署命令不会在服务器安装此插件。

## 1. 从 Windows 准备代码和私有素材

在本仓库根目录用 PowerShell 执行。将示例 SSH 目标换成实际部署账户。代码单独做成完整 Git bundle，包含 `deploy` 的历史，不含工作区文件、私有素材或其他本地分支。这样服务器无需访问开发机的 Git 远端，也无需在旧历史上做 `git pull`。

```powershell
$Target = 'deploy@game.example.org'
$Stage = '.cache/release'
New-Item -ItemType Directory -Path $Stage -Force | Out-Null
git rev-parse deploy
git bundle create "$Stage/deploy.bundle" refs/heads/deploy
if ($LASTEXITCODE) { throw '代码打包失败' }
git bundle verify "$Stage/deploy.bundle"
if ($LASTEXITCODE) { throw '代码包校验失败' }
git bundle list-heads "$Stage/deploy.bundle"
```

### 更新时装索引

先在本机客户端完成国服更新和资源下载，退出客户端。新检出的仓库先运行 `npm.cmd ci`。只更新时装也要单独刷新 `skin_table.json`，`npm run setup` 和基础素材的 `--refresh-index` 都不更新它。下例取 [国服数据镜像](https://github.com/Kengxxiao/ArknightsGameData) 的最新提交，只更新时装表，保留玩法数据版本。先检查新表包含凛御银灰「雪覆伦城」，再备份并替换旧表。

```powershell
$Stage = '.cache/release'
$Stamp = Get-Date -Format yyyyMMddHHmmss
$Table = '.cache/gamedata/excel/skin_table.json'
New-Item -ItemType Directory -Path $Stage,(Split-Path $Table) -Force | Out-Null
$Api = 'https://api.github.com/repos/Kengxxiao/ArknightsGameData'
$Pin = (curl.exe -fsSL --compressed -H 'Cache-Control: no-cache' "$Api/commits/master" | ConvertFrom-Json).sha
if ($LASTEXITCODE -or $Pin -notmatch '^[a-f0-9]{40}$') { throw '无法确定国服数据版本' }
curl.exe -fsSL --compressed -H 'Accept: application/vnd.github.raw+json' "$Api/contents/zh_CN/gamedata/excel/skin_table.json?ref=$Pin" -o "$Table.tmp"
if ($LASTEXITCODE) { throw '下载时装表失败' }
node -e 'const fs=require("node:fs"),read=p=>JSON.parse(fs.readFileSync(p,"utf8")).charSkins; const [tmp,old]=process.argv.slice(1),t=read(tmp); if(!t["char_1045_svash2@sale#20"] || (fs.existsSync(old) && Object.keys(t).length<Object.keys(read(old)).length)) process.exit(1); console.log(Object.keys(t).length)' "$Table.tmp" $Table
if ($LASTEXITCODE) { throw '时装表缺少样例或记录数减少，请核对版本' }
if (Test-Path -LiteralPath $Table) { Copy-Item -LiteralPath $Table -Destination "$Stage/skin_table-$Stamp.json" }
Move-Item -LiteralPath "$Table.tmp" -Destination $Table -Force
if (Test-Path -LiteralPath '.cache/skin_table.json') {
  Copy-Item -LiteralPath '.cache/skin_table.json' -Destination "$Stage/legacy-$Stamp.json"
  Copy-Item -LiteralPath $Table -Destination '.cache/skin_table.json'
}
Write-Output "国服时装表 $Pin"
```

### 提取客户端资源

只用自己有权使用的客户端。按实际位置设置 `$Game`，也可以直接填写 `StreamingAssets\AB\Windows` 目录。已有虚拟环境可复用。Windows 下依次执行各次提取，避免临时文件互相占用。

```powershell
$Game = 'D:\Arknights'
$Py = '.venv-extract/Scripts/python.exe'
if (!(Test-Path -LiteralPath $Py)) { py -3.12 -m venv .venv-extract }
& $Py -m pip install -r tools/local-extract/requirements.txt
if ($LASTEXITCODE) { throw '安装提取依赖失败' }
```

仅更新时装时跳过下面这个代码块。首次部署或升级基础资源时，先备份 `public/assets/local` 和 `data/local-*.json`，再安装玩法插件并提取基础资源。

```powershell
node tools/install-local-plugins.mjs
if ($LASTEXITCODE) { throw '请检查旧插件目录' }
& $Py tools/local-extract/extract.py --game $Game
if ($LASTEXITCODE) { throw '本地素材提取失败' }
node tools/setup.mjs --check --no-local --no-scenes
```

全量美术提取与特效是两个作业。升级时不要给特效作业加 `--fx-add-only`，它会略过已存在的单位。旧索引即使显示版本 3 和非空 `skinFx`，仍可能缺新版技能绑定。若缺战场场景，按 [上游 §6](DEPLOY.md) 使用自己的同版场景包和客户端贴图。检查规程的 `ui/season/act3autochess` 及其 `entry` 分组。

以下命令提取 `data/assets.json` 中干员的所有可用时装和关联召唤物。单独测试凛御银灰时把 `--only skins` 换为 `--only skins/char_1045_svash2`，不要用单人结果覆盖全量插件。自动打包失败时按日志重新运行 `node tools/plugin.mjs pack <目录>`。特效作业直接写入 `public/assets/local/fx` 和 `data/local-fx.json`，请先备份这两处。

```powershell
$Out = "$Stage/skins-" + (Get-Date -Format yyyyMMddHHmmss)
& $Py tools/local-extract/extract.py --game $Game --only skins --skin-table $Table --out $Out
if ($LASTEXITCODE) { throw '时装提取失败' }
$SkinRoot = "$Out/skins"
$Dirs = @(Get-ChildItem -LiteralPath $SkinRoot -Directory -Filter 'local-skins*' | ForEach-Object { $_.FullName })
if (!$Dirs.Count) { throw '没有时装分卷' }
node tools/plugin.mjs check --strict @Dirs
if ($LASTEXITCODE) { throw '时装分卷校验失败' }
& $Py tools/local-extract/extract.py --game $Game --only fx --fx-set used
if ($LASTEXITCODE) { throw '战斗特效提取失败' }
```

**本机启用**时先对比新旧 `skins.json` 和提取日志。将原有 `plugins/local-skins` 及其编号分卷一起移到 `plugins/` 外备份，再将 `$SkinRoot` 里的所有新分卷放入 `plugins/`，运行 `node tools/plugin.mjs check --strict`。重启服务，刷新页面，在「设置 → 外观插件」启用所有分卷。干员和召唤物可能分属不同卷，无需加入房间默认插件。卡片视图下，进入「干员调配 → 凛御银灰 → 卫戍协议」，向下滚到「皮肤」，点选「雪覆伦城」。时装专属语音不在此提取作业内。

**传输**时在同一个 PowerShell 窗口运行。若直接复用现有插件，先设 `$SkinRoot = 'plugins'`。只打包自己的提取结果与选定的外观插件。不要上传整个 `plugins/`、工作台钥匙、调试插件、旧时装目录表或同步脚本。

```powershell
$Parts = @(Get-ChildItem -LiteralPath $SkinRoot -Directory |
  Where-Object { $_.Name -match '^local-skins(?:-([2-9]|[1-9][0-9]+))?$' } |
  ForEach-Object { $_.Name })
if (!$Parts.Count) { throw '没有时装分卷' }
foreach ($Part in $Parts) {
  if (!(Test-Path -LiteralPath "$SkinRoot/$Part/plugin.lock.json")) { throw "请检查并打包 $Part" }
}
tar.exe -cf "$Stage/local.tar" public/assets/local data/local-assets.json data/local-fx.json
if ($LASTEXITCODE) { throw '本地素材归档失败' }
tar.exe -cf "$Stage/skins.tar" -C $SkinRoot @Parts
if ($LASTEXITCODE) { throw '外观归档失败' }
Push-Location $Stage
try {
  $Files = @('deploy.bundle', 'local.tar', 'skins.tar')
  $Files | ForEach-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath $_).Hash.ToLowerInvariant() + '  ' + $_ } |
    Set-Content -Encoding ascii SHA256SUMS
  ssh $Target 'umask 077 && mkdir -p ~/sp-incoming'
  if ($LASTEXITCODE) { throw '无法准备服务器接收目录' }
  scp @Files SHA256SUMS "${Target}:sp-incoming/"
  if ($LASTEXITCODE) { throw '传输失败' }
} finally { Pop-Location }
```

## 2. Linux 备份与分离升级

示例假设旧仓库位于 `/opt/Stronghold-Protocol`，部署账户也是服务账户。使用 Bash、Node.js 22 或 24、npm、Git、rsync、curl 和 tar。先检查磁盘空间以及 systemd 单元的账户、路径、环境变量和启动命令。下列命令在同一个 Bash 会话内执行。

```bash
set -euo pipefail
umask 077
old=/opt/Stronghold-Protocol
inbox="$HOME/sp-incoming"
unit=stronghold.service
stamp=$(date +%Y%m%d-%H%M%S)
backup="$HOME/sp-backup-$stamp"
release="/opt/stronghold-releases/$stamp"
systemctl cat "$unit"
node -v
df -h /opt "$HOME"
cd "$inbox"
sha256sum -c SHA256SUMS
cd "$old"
git status --short --branch
mkdir "$backup"
git rev-parse HEAD > "$backup/previous-head"
git diff HEAD --binary > "$backup/uncommitted.patch"
cp -a plugins "$backup/"
for f in data/local-assets.json data/local-fx.json data/local-skins.json; do
  if [ -f "$f" ]; then cp -p "$f" "$backup/"; fi
done
git bundle verify "$inbox/deploy.bundle"
git fetch --no-tags "$inbox/deploy.bundle" refs/heads/deploy
rev=$(git rev-parse FETCH_HEAD)
test "$rev" = "$(git bundle list-heads "$inbox/deploy.bundle" refs/heads/deploy | cut -d' ' -f1)"
sudo install -d -o "$(id -un)" -g "$(id -gn)" -m 0750 /opt/stronghold-releases
git worktree add --detach "$release" "$rev"
cd "$release"
npm ci
node tools/install-local-plugins.mjs
```

保留旧仓库及其 `.git`，新工作树仍使用这个对象库。若服务设置了 `SP_PLUGINS=off` 或 `fixed`，需先核对它对房间策略的覆盖。下例是仅安装本页插件的新目录。若旧服有其他准入限制，合并原策略后再切换。服务账户有权读取的旧钥匙只在服务器本地沿用。

```bash
tar -xf "$inbox/local.tar" -C "$release"
tar -xf "$inbox/skins.tar" -C "$release/plugins"
if [ -f "$old/plugins/.studio-key" ]; then
  install -m 0600 "$old/plugins/.studio-key" plugins/.studio-key
fi
cat > plugins/config.json <<'JSON'
{
  "rooms": "host",
  "default": ["balance-deploy", "roster-clemnt", "act3-h2-enemy-balance", "act3-balance-deploy"],
  "allow": ["balance-deploy", "roster-clemnt", "act3-h2-enemy-balance", "act3-balance-deploy"],
  "classes": { "cosmetic": true, "content": true }
}
JSON
```

## 3. 下载基础资源并验收

基础素材和字体另行同步。可从已有同版本、获得授权的私有资源库增量下载，下面的 `library` 指向该机项目的 `public/`。也可挂载自己的资源库，把它改为本地路径。先复用旧服务器文件，再按校验和补齐新文件和内容变化，排除上一步已独立提取的 `local/`。没有 `--delete`，旧版本目录保持原样。背景音乐只沿用自己已获授权的本地文件。

```bash
mkdir -p public/assets public/fonts
if [ -d "$old/public/assets" ]; then
  rsync -a --exclude=/local/ "$old/public/assets/" public/assets/
fi
if [ -d "$old/public/fonts" ]; then
  rsync -a "$old/public/fonts/" public/fonts/
fi
library='assets@files.example.org:/srv/stronghold/0.4.2/public'
rsync -ac --partial --info=progress2 --exclude=/local/ --exclude=/audio/bgm/ "$library/assets/" public/assets/
rsync -ac --partial --info=progress2 "$library/fonts/" public/fonts/
```

若没有现成资源库，可以用下面的 Bash 命令替代从 `library` 下载的两行。它在独立的临时目录运行这一版的基础素材下载器，按下载清单排除背景音乐，再复制素材和字体。服务工作树的下载器和 `data/assets.json` 保持原样。只在有权使用素材时执行。保留 `stage` 便于检查下载报告或断点续传。

```bash
cd "$release"
mkdir -p .cache
stage=$(mktemp -d "$release/.cache/asset-stage-XXXXXXXX")
git archive HEAD | tar -xf - -C "$stage"
(
  cd "$stage"
  node --input-type=module <<'JS'
import fs from 'node:fs';
const path = 'tools/fetch-assets.mjs';
const source = fs.readFileSync(path, 'utf8');
const plan = 'const leaves = collectLeaves(plan.template);';
if (!source.includes(plan)) throw new Error('下载计划已变化，请先核对版本');
fs.writeFileSync(path, source.replace(plan, `const leaves = collectLeaves(plan.template)
    .filter(({ leaf }) => leaf.alts.every(a => !a.rel.startsWith('audio/bgm/')));`));
JS
  node tools/fetch-assets.mjs --asset-source=direct --concurrency=6 --allow-shrink
)
rsync -a --exclude=/local/ --exclude=/audio/bgm/ "$stage/public/assets/" public/assets/
rsync -a "$stage/public/fonts/" public/fonts/
```

`--allow-shrink` 仅用于上述临时副本，因为它的清单排除了音乐。不要在服务工作树上运行该参数。需要镜像时将 `direct` 换成 `mirror`。失败时查看 `$stage/.cache/assets-report.json`，在该临时目录重跑下载器后再同步两个目录。

若资源在 Windows 电脑上，可在已补齐资源的项目根目录通过 PowerShell 执行以下命令，替代上面两条从 `library` 下载的命令。在 Linux 新目录用 `tar -xf "$inbox/base.tar"` 解包。缺少的背景音乐如需使用，从本地已授权的媒体库恢复到 `public/assets/audio/bgm/`。

```powershell
tar.exe -cf "$Stage/base.tar" --exclude=public/assets/local --exclude=public/assets/audio/bgm public/assets public/fonts
if ($LASTEXITCODE) { throw '基础素材归档失败' }
Get-FileHash -Algorithm SHA256 "$Stage/base.tar"
scp "$Stage/base.tar" "${Target}:sp-incoming/"
```

验收时检查工具输出。setup 遇到缺图、缺音或分组不全时可能只给警告。先核对缺失清单，确认可接受的降级项，避免仅凭退出码切换。

```bash
cd "$release"
node tools/setup.mjs --check --no-local --no-scenes
node tools/doctor.mjs
node tools/plugin.mjs check --strict
git diff --exit-code HEAD -- data/
node -e 'const x=require("./public/assets/local/fx/index.json"); const n=Object.keys(x.skinFx||{}).length; console.log("skinFx",n); if(!n) process.exit(1)'
node --test test/render/vfx-*.test.js test/plugins/roster-clemnt.test.js
(
  HOST=127.0.0.1 PORT=3101 node server/index.js > "$backup/staging.log" 2>&1 &
  pid=$!
  trap 'kill "$pid" 2>/dev/null || true' EXIT
  curl -fsS --retry 15 --retry-connrefused --retry-delay 1 http://127.0.0.1:3101/healthz
  kill -0 "$pid"
)
```

上面的预检会自动停止临时进程。需要浏览器验收时，在新目录单独运行 `HOST=127.0.0.1 PORT=3101 node server/index.js`，再从电脑执行 `ssh -N -L 3101:127.0.0.1:3101 deploy@game.example.org` 并访问 `http://127.0.0.1:3101`。确认第二期下半房间预置两个玩法插件，切到规程不带入。启用个人外观并换装，检查模型、召唤物和命中特效，再停用插件检查还原。

## 4. 切换与回滚

以下仅适用于 [上游 systemd 示例](DEPLOY.md) 的相对入口 `ExecStart=/usr/bin/node server/index.js`。若使用绝对入口、容器挂载、额外静态目录或其他进程管理方式，同步更换对应路径。先确认没有进行中的对局。记录本次新增的 drop-in 路径，保留原有配置。

```bash
drop="/etc/systemd/system/$unit.d/99-deploy-$stamp.conf"
test ! -e "$drop"
printf '%s\n' "$drop" > "$backup/drop-in"
sudo mkdir -p "/etc/systemd/system/$unit.d"
printf '[Service]\nWorkingDirectory=%s\n' "$release" | sudo tee "$drop" >/dev/null
sudo systemctl daemon-reload
sudo systemctl restart "$unit"
systemctl show "$unit" -p WorkingDirectory -p ActiveState
curl -fsS --retry 10 --retry-connrefused --retry-delay 1 http://127.0.0.1:3000/healthz
sudo journalctl -u "$unit" -n 40 --no-pager
```

若启动失败或验收异常，只移除本次新增的配置。重新连接后请先从备份目录的 `drop-in` 核对并恢复变量 `drop`，把 `unit` 设回实际服务名。端口按现场配置替换。

```bash
sudo rm -- "$drop"
sudo systemctl daemon-reload
sudo systemctl restart "$unit"
systemctl show "$unit" -p WorkingDirectory -p ActiveState
curl -fsS --retry 10 --retry-connrefused --retry-delay 1 http://127.0.0.1:3000/healthz
```
