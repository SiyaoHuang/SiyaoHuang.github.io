# 绯翎与霜刃

两名原创剑士采用赛璐璐明暗分色。绯翎戴黑漆叠甲，霜刃戴青花白瓷半面甲。两者都露出眉眼和上颊。烬将保留原来的武将面甲。

## 结构

- [faces.js](faces.js) 用横截面建立头骨，额头、眉骨、眼窝、颧骨和鼻梁直接改变顶点位置。眼白为凸面，虹膜、瞳孔、反光点、眼睑、睫毛和眉毛分别成形。角色脸部没有使用照片、生成图或整脸纹理。
- 半面甲按鼻托、护颊、内衬、镶边和系带分件。绯翎的叠片与霜刃的瓷面花饰都能参与切割。
- [performance.js](performance.js) 分别控制视线、眨眼、蓄力和受击。每名角色保存一份独立的眼部顶点。旧的网格被切开后，表情控制停止写入。
- [light.js](light.js) 给皮肤和眼睑使用同一组色阶，为发束、瓷面、黑漆和镀金分开处理高光。皮肤上的局部坐标用于控制明暗交界和保持切开后的着色连续。
- [tests/performer.test.cjs](tests/performer.test.cjs) 用射线检查闭眼时瞳孔和高光的遮挡，同时检查眨眼过程中切开网格后的状态。

## 视觉参考

以[《鬼灭之刃 火之神血风谭 2》官方战斗画面](https://game.kimetsu.com/hinokami2/mode/)和[角色展示](https://game.kimetsu.com/hinokami2/character/)为眉眼线条、发束和分色的观察参考。三维结构、角色设计和运行时代码由本项目自行实现。参考画面没有随游戏分发。

## 动作资料与授权

[sword-motion.js](sword-motion.js) 的输入是 Quaternius 发布的 [Universal Animation Library 2](https://quaternius.com/packs/universalanimationlibrary2.html) 免费标准版，按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 提供。源文件为 [UAL2_Standard_RM.glb 的公开镜像](https://github.com/NafisRayan/Animate-Rigged-Humanoid-No-Blender)。游戏只保留五段动作中选出的关节位置和角度，不需要额外下载安装动作包。

| 源动作 | 采用的部分 |
| --- | --- |
| Sword_Regular_A | 霜刃上挑时的重心和腕部弧线 |
| Sword_Regular_B | 横扫时的肩线、肘部方向和对侧手平衡 |
| Sword_Regular_C | 落斩上举、跨步和下压 |
| Sword_Block | 收肩下沉和护手 |
| Hit_Knockback | 受击时躯干后仰 |

将源骨骼的局部矩阵沿父子结构累乘，得到世界坐标。以骨盆为原点，提取肩线的偏航与侧倾、脊柱俯仰、两腕和持刀肘的位置。关键帧序号和单位见数据文件。挥击时使用三次曲线重采样，在攻击动作与命中帧之间校准时间，再让逆运动学适配不同的体型、持刀侧和残刃长度。

角色建模还对照了 Mint 的 [Anime Head Base Mesh](https://mint.gg/free-3d-models/anime-head-base-mesh)（CC0）侧面截线，以及 [Arc System Works 对斜侧视角眼部建模的讲解](https://www.youtube.com/watch?v=IbhA_TST70s)。项目中采用自建头部和可变形的眼部网格，未打包外部头模。

## 表情与反应

眼珠在来刀时短暂追踪刀身，速度快于颈部。蓄力会压低眉头，破势时虹膜收缩，受击时左右眼出现幅度不同的瞬目。额发在头部转动后跟随，独立于后发、衣摆、手指和持刀姿态。各角色的状态互不共享。
