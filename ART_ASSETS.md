# 敵画像素材

ゲーム内の画像は外部画像サービスを参照せず、同じリポジトリから配信します。既存の扉・街・施設画像は保持しました。

## 新規素材

| 保存ファイル | 用途 | 最適化後 |
|---|---|---|
| `monsters.webp` | 基本敵10体、亡霊・墓守術師・石像、ボス3体の計16体 | 640×640、106,250バイト |
| `monsters-elite.webp` | 古墓の骸骨兵、神殿の魔導師、深淵の怨霊の3体 | 600×200、29,614バイト |

ChatGPTの組み込み画像生成を使用し、透過アトラスを生成しました。WebPへの変換・縮小で軽量化しています。ゲーム内ではCSSで各セルを指定し、個別の敵として描画します。生成元PNGは開発時の素材であり、ゲームはWebPだけを利用します。

## 生成プロンプト

### 基本素材

Create one production game monster sprite atlas asset, square 4 by 4 uniform grid, 16 separate evenly spaced full body monsters, each entirely contained in its cell with generous padding, TRANSPARENT background, no text, no grid lines. Original realistic medieval dark fantasy, detailed painterly material, muted indigo gray and warm golden torch rim lighting. EXACT row-major order: row1 emerald slime, giant rat, giant bat with spread wings, dog-faced kobold with dagger; row2 green goblin with club, skeleton with rusty sword, zombie in ragged clothes, armored tusked orc; row3 gray wolf, masked bandit with short bow, spectral wraith, robed necromancer; row4 stone temple guardian golem, large dungeon jailer boss with iron axe, crowned undead grave lord boss, ancient violet dragon boss. All face viewer, no scenery, no letters, no logos. Each cell square same size, consistent scale adapted to fit whole monster, clean alpha silhouette.

### 上位種

One supplementary game sprite atlas, exactly THREE equal square cells in a single horizontal row. Transparent background, no text, no grid lines, full bodies entirely inside each cell with generous padding, separated silhouettes. Original realistic medieval dark fantasy painted game enemy art, heavy rich material textures, muted indigo gray gold colors, warm torch rim light, facing viewer. Left cell: an ancient skeletal soldier wearing corroded bronze funerary armor carrying a chipped crescent polearm, distinct from ordinary rusty sword skeleton. Middle cell: an elegant sinister temple mage in midnight blue robes and gold engraved bird-like helmet, holding a glowing crystal staff, distinct from a ragged grave necromancer. Right cell: a tall regal abyssal wraith with tattered purple funeral shroud and floating gold broken chains and deep blue spectral flame, distinct from a white ghost. Clean alpha, no scenery, no weapons crossing cell boundaries, no labels, no copyrighted characters.
