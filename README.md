# 近居 · 北京朝阳租房地图

[打开免登录页面](https://zac7070.github.io/chaoyang-homes/) · [查看当前 JSON](data/homes.json) · [维护者编辑数据](https://github.com/zac7070/chaoyang-homes/edit/main/data/homes.json)

这是个人找房用的静态地图。房源按公开线索归组，价格和在租状态需向发布者确认。地图采用[高德嵌入地图](https://amap.com/ssr/doc/embed-map)，园所性质按[朝阳区幼儿入园登记报名服务平台](https://yery.bjchyedu.cn/)核对。公办园招生范围和名额以当期公告为准。

## 看房模式

默认打开高德地图，底部卡片和地点编号对应。可以切到[图文列表](https://zac7070.github.io/chaoyang-homes/#view=list)或[只看有图](https://zac7070.github.io/chaoyang-homes/#view=list&pics=1)。切换时保留筛选条件和页码。点图片可放大，左右滑动或按方向键切换。点房源信息查看路线、原帖和待确认事项。

图片来自相应的公开招租笔记，包含原帖配图或视频封面。图片仅供判断装修、格局，具体房况以现场为准。无图时显示占位。新增图片先将可公开的房源图片放入 `assets/rooms/`，再在对应房源增加可选字段 `photos`，例如 `[{"src":"assets/rooms/example.webp"}]`。每张图片的 `xhs` 可关联本组 `sources` 中的笔记编号，视频封面另标 `"cover":true`。不得上传带有个人联系方式、隐私或定位元数据的图片。增量更新同一组时也需保留原图片数组。

## 更新方式

1. 页面右上角打开「··· → 数据管理」，先导出当前 JSON 备份。可以粘贴 JSON，或选取 JSON 和带约定数据块的 HTML 文件。网页只读取指定数据块，不执行传入的脚本。
2. 预览确认后导出合并好的 `homes.json`。本机预览只影响当前浏览器。「恢复线上数据」清除预览，收藏保留。
3. 维护者在 GitHub 把 [data/homes.json](https://github.com/zac7070/chaoyang-homes/edit/main/data/homes.json) 的内容替换成这份完整 JSON，核对差异后提交到 `main`。GitHub Pages 会在同一网址重新发布。部署结束后在数据管理中刷新。线上更新需要仓库写入权限，浏览、搜索、收藏、分享不需要账号。
4. 房源和提交历史都是公开的。不要上传私人账号、电话、凭据、原始聊天或带登录参数的分享链接。学校招生电话仅填写官方公开值。对外分享筛选时，链接会包含筛选条件。

## 增加来源或新房源

增量导入按 `homes[].id` 处理。新 ID 追加，同 ID 替换整条记录。保留同一套房的多平台来源时，将原来源和新来源一起写入 `sources`。只想下架一组时，在增量包中传入 `{"id":"待下架编号","inactive":true}`。在完整文件中也可直接删除这条记录。详情链接和收藏依赖稳定的 ID。

下列格式示例是演示数据，不是实际招租信息。沿用已有 `area` 会直接复用该位置的地铁、公办园和电动车路线。

```json
{
  "version": 1,
  "updated": "2026-12-23",
  "homes": [{
    "id": "demo-001",
    "area": "bj20",
    "rent": 5800,
    "role": "示例平台",
    "owner": false,
    "spec": "格式示例 · 两室一厅",
    "note": "仅示范字段，请勿发布",
    "check": true,
    "sources": [{
      "site": "示例平台",
      "title": "演示数据",
      "date": "2026-12-23",
      "url": "https://example.com/listing"
    }]
  }]
}
```

- `updated` 是数据核对日。日期采用北京时间 `YYYY-MM-DD`，来源 `date` 填原发布日期，不能用最近编辑时间替代。若来源只能确认发布时间范围，可将最早、最晚日期分别写入 `dateFrom`、`date`，并在备注说明依据。发布时长过滤以 `updated` 为基准，范围取较早一天。房源不会自动续期或删除。
- `rent` 为整套月租，单位是元。`size` 为平方米，`floor` 为整数层，`elevator` 表示是否有电梯，未知时省略。`owner` 表示发布者自述房东。`check` 表示报价、户型或渠道有重点待核项，默认收起。`estimate` 用于大致报价。原帖只写起价或“4000+”时，`fromPrice` 设为 `true`，按起价加 `+` 展示，最高预算等于起价时收起该条。`tag` 为可选短标签。
- 每条来源填写 `site`、`title`、`date`，可附公开 HTTPS 网址 `url`。小红书可用 `xhs` 填写 24 位公开笔记 ID。访客可以唤起 App 或按标题查找，第三方可能要求登录。
- 导入网页时，将相同 JSON 放入 `<script type="application/json" id="jinju-data">…</script>`。可直接粘贴源码。普通网页需要先把房源字段映射成上述格式。不要把完整页面或第三方脚本上传到网站目录。
- 选择「替换全部数据」时需同时提供 `destination`、`areas`、`stops`、`schools` 和 `homes`。增量方式也可添加新地点。地点字典按 ID 整项替换，不做字段级拼接。

## 新增地图位置

参照 `data/homes.json` 中的 `areas.bj20`、`stops.m12` 和 `schools.kgT`。地点包含 `name` 和 `pos`，用[高德坐标拾取](https://maps.amap.com/ssr/coordinate-picker)获取 GCJ-02 坐标，按经度、纬度排列。不要使用百度坐标或精确到门牌内的私人地点。

- `stops` 记录 10 号线车站名与出入口 `exit`。`schools` 仅登记核实为公办的园区，填写 `public: true`、园址、可选的官方电话 `phones` 和备注 `remark`。
- `areas` 记录参考点。`stops` 和 `schools` 数组元素形如 `{"id":"m12","min":7,"m":495}`，分别引用对应位置并记录成人步行分钟数、米数。`ride` 形如 `{"min":9,"m":2000}`，记录高德电动车到通勤终点的分钟数、米数。学校可填写送园后的 `stops` 和 `ride`。数字由维护者核对后录入，页面按坐标打开交互路线，实时结果可能变化。
- 参考点变动时需重算相关路线。更换 `destination` 时需全量替换并更新所有骑行数据。页面按 10 组房源分页，同页同一落点共用标记。

## 本地检查

静态站点不需要构建或服务器数据库。可在目录里启动 `python3 -m http.server 8080 --bind 127.0.0.1`，浏览器打开 `http://127.0.0.1:8080/`。直接双击 HTML 无法正常加载模块和 JSON。

Node.js 22 及以上可使用以下本地工具。默认只检查，带 `--write` 才写文件。工具不执行 Git 操作。

```sh
node update.mjs check
node update.mjs merge /path/to/changes.json
node update.mjs merge /path/to/changes.json --write
node update.mjs replace /path/to/homes.json --write
```


## 分享

点击「分享」可在本机生成指向当前页面的二维码，或复制筛选条件、单条房源与路线的链接。收藏夹里可主动选用「分享」发送当前筛选范围内的收藏。二维码由随站点提供的 [qrcode-generator 2.0.4](https://github.com/kazuhikoarase/qrcode-generator) 生成，[MIT 许可](assets/qr/LICENSE.txt)。本站不向第三方传送分享链接来生成二维码。
