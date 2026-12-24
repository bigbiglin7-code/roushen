# 肉身证券

把身体当股票操盘的手机网页。吃是买入，练是卖出，睡觉是夜盘，体重是空单。每天收盘出一张战报，顺便损你一句。

**[打开就能用](https://roushen.pages.dev)** · [先看演示账户](https://roushen.pages.dev/?demo) · [使用说明](使用说明.md)

![大盘、交易、战报三个页面，演示数据](docs/screens.png)

不用注册，没有服务器，记录只存在你自己的浏览器里。不接真实股市，不涉及真钱。

> Roushen Securities is a Chinese-language fitness tracker that looks like a stock trading app: food is buying, training is selling, sleep is the overnight session, and your body has an index. Static site, zero dependencies, all data stays in your browser. AGPL-3.0.

## 能做什么

- **一个指数看全部**　饮食、训练、睡眠、体重合成一条 K 线。涨就是变好。
- **丢进来就记**　一段话、一份 Markdown、Word、Excel 或苹果健康导出包，读完直接入账，能整批撤回。识别靠本地规则，不联网。
- **训练**　1500 多个动作，能搜能自己加。重量、次数、计时、距离都能记。
- **营养**　碳水、蛋白、脂肪、咖啡因和十几种微量营养。没写就显示没写，不替你编。
- **5+2 和 16+8**　默认关着，自己打开才生效。
- **毒舌战报**　三档强度，从「留点面子」到「往死里骂」。默认最狠，带粗口，在「我的」里能调低，也能一键去脏字。
- **接自己的云端文档**　月记放在谷歌云盘的，点一下「更新」就同步。默认关着。

## 先看这个

热量和消耗都是估算，**不是医疗建议**。

- 有过进食问题的，别用这个。它会盯着热量，还会骂人。
- 怀孕、有糖尿病或别的慢性病，先问医生，别开轻断食。
- 未满 18 岁不提供减脂目标。吃得太少算熔断，要跌，程序不会夸你吃得少。

## 数据去了哪

哪也没去。没有账号、统计和埋点。只有两种情况会联网，都要你自己动手开：

- **拍照估热量**　用你自己填的密钥，照片直接发给你选的服务商。
- **云端文档**　读你自己谷歌账号里的脚本，只在你点「更新」或试读时。

换手机、清浏览器之前，先在「我的」里导出备份。

## 在自己电脑上跑

要有 Node.js（在 26 版上测过）。没有依赖，不用 `npm install`。

```
npm start        打开 http://localhost:8790
npm test         跑测试，几秒钟
npm run stamp    改过页面文件后必须运行，会更新版本号，生成 publish 文件夹
```

Windows 上也可以双击 `启动肉身证券.bat`，同一个 Wi-Fi 下的手机也能打开。网址加 `?demo` 直接进演示账户，数据是编的。

## 自己架一份

先运行 `npm run stamp`，再把 `publish` 文件夹里的东西放到任何能放静态网页、有 https 的地方。Cloudflare Pages、GitHub Pages、自己的服务器都行。

- 网址定了就别换。记录跟着网址走，换了要靠备份搬。
- 改过代码再架给别人用的，按许可要在网页上给出你那份源码的链接。地址写在 `js/pages.js` 的 `SOURCE`，会显示在「我的」页最下面。

## 一起改

看 [CONTRIBUTING.md](CONTRIBUTING.md)。最缺的是读不出来的记录写法、别的手表的导出文件和更好笑的毒舌。

**报问题时别贴自己的真实记录**，照着写法编一份假的就行。

## 作者

[bigbiglin7-code](https://github.com/bigbiglin7-code) 想的点子、定的规则，代码是和 Claude 一起写的。

## 许可

代码用 [AGPL-3.0](LICENSE)：随便用、随便改，也可以收费。但改过之后，不管是发给别人还是架成网站，都要用同样的许可公开源码。

动作库的来源写在 [NOTICE.md](NOTICE.md)。
