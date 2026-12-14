# NORMAL · Storyboard Workspace

[协作站点](https://normal-lab-storyboard-46.tastyjuice8.chatgpt.site)

## 团队协作

- 在分支上修改并提交 Pull Request，检查通过后合并到 main。只有 main 参与站点同步。
- 在 worker/board.html 修改双语界面、分镜及分工。镜头 ID 关联线上素材、留言和状态，修改文案时保持 ID 不变。
- public/visual-3.jpg 至 visual-7.jpg 为 Young 的 Visual Direction v4 对应页图。Storyline v4 分镜与来源保存在页面中。
- worker/index.ts 处理共享数据和文件。线上 D1、R2 数据独立于 Git。不要提交用户素材、备份、凭据或本地数据库。

## 本地验证

使用 Node.js 22.13 或更新的 22.x 版本。首次运行安装依赖并初始化本地数据库。

```sh
npm ci
node scripts/check-board.cjs
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_board.sql
npm run start
```

后续修改后重新运行检查和构建，再启动本地预览。数据库结构变更请追加 drizzle 迁移文件。

## main 自动发布

任何成员推送或合并到 main 都会运行 Storyboard checks。Pull Request 只检查，main 检查通过后由 publish 任务签名并更新 normal-live 分支。请勿手动编辑该分支。GitHub Actions 直接通知原站，通知受阻时访问首页会在后台检查清单，稍后刷新即可看到新版。访问 /_release 查看站点当前使用的 GitHub SHA。文件校验失败会保留上一版。

自动发布范围为 worker/board.html 与 public/ 内的静态资源，单个文件上限 25 MiB。页面使用 /_published/文件名 引用 public/ 文件可避免与旧版内置静态文件冲突。请勿将密钥、数据库或用户上传内容放在 public/。服务端 worker、数据库迁移、托管配置仍需经 Sites 完整部署。仓库管理员应保护 main，只合并已信任的代码。发布私钥仅保存在 Actions secret NORMAL_RELEASE_KEY，站点持有验签公钥。
