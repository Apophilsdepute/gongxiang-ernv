// AUTH-DEMO-POLISH: the FICTIONAL people and content of the demonstration enrichment layer.
//
// Every person, post, comment, request and message below is invented for the classroom demonstration. Nothing
// describes a real person or a real event. The text avoids the screening phrases (care, medical, payment and
// contact-information rules), so nothing is held for review; the builder still checks every outcome.
//
// Times: `t` is the hour (0–40) after the start of the enrichment at which the action happens (comments, likes and
// the lines of a conversation follow in quarter-hour steps); the builder moves
// the demo clock forward through the ordinary OPS clock (forward only) so the feed and the inbox read naturally.
import type { AREA_CODES, ORDER_CATEGORIES } from '../domain/orders.ts';
import type { AVAILABILITY_SLOTS, PROFILE_ACTIVITIES } from '../domain/companions.ts';

type Area = (typeof AREA_CODES)[number];
type Activity = (typeof PROFILE_ACTIVITIES)[number];
type Slot = (typeof AVAILABILITY_SLOTS)[number];
type Category = (typeof ORDER_CATEGORIES)[number];

export type NpcKind = 'student' | 'elder' | 'family' | 'member';
export type Npc = {
  key: string;
  name: string;
  age: number;
  area: Area;
  kind: NpcKind;
  bio: string;
  /** student: the published companion profile. */
  profile?: { headline: string; activities: Activity[]; availability: Slot[]; areas: Area[]; rateYuan: number };
  /** family: the person they arrange companionship for (an accountless recipient). */
  recipient?: { name: string; age: number };
};

export const ROLE_LABEL: Record<NpcKind, string> = {
  student: '在校大学生 · 陪伴者（模拟认证）',
  elder: '社区长者',
  family: '家属',
  member: '社区居民',
};

/** The principal personas of the presentation dataset (keys used below). */
export const PRINCIPALS = { wang: 'p-wang', li: 'p-li-daughter', chen: 'p-chen', zhou: 'p-zhou', lin: 'p-community' } as const;

const S = (key: string, name: string, age: number, area: Area, bio: string, headline: string, activities: Activity[], availability: Slot[], areas: Area[], rateYuan: number): Npc => ({
  key,
  name,
  age,
  area,
  kind: 'student',
  bio,
  profile: { headline, activities, availability, areas, rateYuan },
});
const E = (key: string, name: string, age: number, area: Area, bio: string): Npc => ({ key, name, age, area, kind: 'elder', bio });
const F = (key: string, name: string, age: number, area: Area, bio: string, rName: string, rAge: number): Npc => ({ key, name, age, area, kind: 'family', bio, recipient: { name: rName, age: rAge } });
const M = (key: string, name: string, age: number, area: Area, bio: string): Npc => ({ key, name, age, area, kind: 'member', bio });

export const NPCS: readonly Npc[] = [
  // ---- Students (16), mostly in Haidian near campus ----
  S('ziHan', '周子涵', 21, 'bj-haidian', '历史系大三。从小跟爷爷下象棋，最爱听长辈讲胡同里的旧事。', '会下象棋，也爱听老故事，说话慢、不着急。', ['chat', 'mahjong'], ['weekday_afternoon', 'weekend_afternoon'], ['bj-haidian', 'bj-xicheng'], 60),
  S('yiZhou', '林一舟', 22, 'bj-haidian', '计算机专业，在社区帮长辈调过很多台手机。口头禅是“不急，再点一次”。', '手机设置、视频通话、扫码，一步一步慢慢教。', ['smartphone', 'chat'], ['weekday_morning', 'weekend_morning'], ['bj-haidian'], 70),
  S('nuo', '许诺', 20, 'bj-haidian', '中文系学生，喜欢朗读。读报念书、讲讲新闻都可以。', '读报、念书、聊新闻，声音洪亮吐字清楚。', ['reading', 'chat'], ['weekday_afternoon', 'weekend_morning'], ['bj-haidian', 'bj-xicheng'], 55),
  S('zhiXia', '宋知夏', 21, 'bj-haidian', '社会学专业，做过两年社区志愿者。喜欢在公园里慢慢走。', '散步、聊天、陪着晒太阳都行。', ['park_walk', 'chat'], ['weekend_morning', 'weekend_afternoon'], ['bj-haidian', 'bj-chaoyang'], 60),
  S('haoRan', '郑浩然', 22, 'bj-haidian', '业余摄影爱好者，周末常扛着相机去颐和园附近拍晚霞。', '陪长辈逛公园，顺便教教手机拍照。', ['park_walk', 'smartphone'], ['weekend_morning', 'weekend_afternoon'], ['bj-haidian'], 65),
  S('yuTong', '何雨桐', 20, 'bj-haidian', '学英语的，爱笑。家里有个快九十岁的太姥姥，跟老人聊天特别自在。', '聊天解闷，也可以教几句简单英语。', ['chat', 'reading'], ['weekday_afternoon'], ['bj-haidian', 'bj-xicheng'], 50),
  S('xiaoMan', '唐小满', 19, 'bj-haidian', '舞蹈专业大一，周末偶尔去广场跟阿姨们一起跳。', '性格活泼，散步聊天、陪着活动活动都可以。', ['park_walk', 'chat'], ['weekend_morning'], ['bj-haidian'], 50),
  S('siYuan', '梁思远', 23, 'bj-xicheng', '研一，麻将和象棋都会一点，输了也乐呵。', '麻将三缺一可以叫我，象棋也能陪两盘。', ['mahjong', 'chat'], ['weekday_afternoon', 'weekend_afternoon'], ['bj-xicheng', 'bj-haidian', 'bj-dongcheng'], 60),
  S('jingYi', '韩静怡', 22, 'bj-fengtai', '住丰台，周末回家顺路。做事细心，记性好。', '陪聊、读报，帮着整理手机里的照片。', ['chat', 'smartphone', 'reading'], ['weekend_morning', 'weekend_afternoon'], ['bj-fengtai', 'bj-xicheng'], 55),
  S('yiFan', '曹一凡', 21, 'bj-haidian', '食堂吃腻了自己学做饭，最拿手西红柿炒蛋。聊起家常菜就停不下来。', '聊天、散步，跟长辈交流家常菜做法。', ['chat', 'park_walk'], ['weekday_afternoon', 'weekend_afternoon'], ['bj-haidian'], 50),
  S('suNian', '苏念', 21, 'bj-chaoyang', '新闻专业，爱拿小本子记长辈讲的故事。', '陪聊天、听故事，也能帮着读读新闻。', ['chat', 'reading'], ['weekday_afternoon', 'weekend_morning'], ['bj-chaoyang', 'bj-dongcheng'], 60),
  S('yuHang', '方宇航', 22, 'bj-chaoyang', '经贸专业，周末在朝阳公园跑步。耐心好，不怕重复讲。', '教手机、陪散步，慢慢来。', ['smartphone', 'park_walk'], ['weekday_morning', 'weekend_morning'], ['bj-chaoyang'], 65),
  S('keXin', '邓可欣', 20, 'bj-haidian', '练了十年书法，周末在社区活动中心教小朋友写毛笔字。', '陪长辈写写字、聊聊天，安静坐一下午也行。', ['chat', 'reading'], ['weekend_afternoon'], ['bj-haidian', 'bj-xicheng'], 60),
  S('jiaShu', '罗嘉树', 21, 'bj-haidian', '林学专业，认识公园里大部分的树，散步时能讲上半天。', '公园散步，顺便认认花草树木。', ['park_walk', 'chat'], ['weekday_morning', 'weekend_morning'], ['bj-haidian'], 55),
  S('qing', '蒋晴', 22, 'bj-dongcheng', '在东城长大，对南锣、钟鼓楼一带特别熟。', '陪聊、陪散步，聊聊老东城。', ['chat', 'park_walk'], ['weekend_morning', 'weekend_afternoon'], ['bj-dongcheng', 'bj-xicheng'], 60),
  S('ziMo', '姚子墨', 20, 'bj-xicheng', '学社会工作，正在练习怎么当一个好的倾听者。', '聊天、读报，陪着解解闷。', ['chat', 'reading', 'smartphone'], ['weekday_afternoon'], ['bj-xicheng', 'bj-dongcheng'], 50),

  // ---- Elders with their own accounts (10) ----
  E('liuJg', '刘建国', 72, 'bj-haidian', '退休数学老师，象棋下了五十年。最近在学用手机看棋谱。'),
  E('sunGl', '孙桂兰', 68, 'bj-xicheng', '写了几十年毛笔字，喜欢养花。孙女在外地上学，常给她发视频。'),
  E('maSz', '马淑珍', 75, 'bj-haidian', '麻将桌上的“常胜将军”，嗓门大，心热。'),
  E('guoZh', '郭振华', 79, 'bj-fengtai', '从机械厂退休，喜欢听收音机、修小东西。'),
  E('wuXy', '吴秀英', 71, 'bj-chaoyang', '广场舞队的领队，每天早上准时出现在公园。'),
  E('yangDh', '杨德厚', 81, 'bj-dongcheng', '当了三十多年邮递员，熟悉东城每一条胡同。'),
  E('fengYm', '冯玉梅', 69, 'bj-haidian', '爱做饭，包饺子一绝。老伴走后一个人住，喜欢热闹。'),
  E('tianGq', '田国庆', 74, 'bj-xicheng', '京剧票友，象棋也下得不错。'),
  E('huangLh', '黄丽华', 66, 'bj-haidian', '刚退休，正努力学智能手机，想跟上孙子的节奏。'),
  E('gaoM', '高明', 77, 'bj-chaoyang', '以前在报社做排版，现在每天读两份报纸。'),

  // ---- Family members (7), each with an accountless relative ----
  F('heNs', '何女士', 43, 'bj-haidian', '医护工作，经常倒班，想给父亲找个能聊天的伴。', '何爷爷', 80),
  F('xuXs', '徐先生', 48, 'bj-xicheng', '工程师，常年出差。母亲一个人住在西城。', '徐奶奶', 82),
  F('pengNs', '彭女士', 39, 'bj-fengtai', '两个孩子的妈妈，公公住在丰台，想让他多出门走走。', '彭爷爷', 78),
  F('xieXs', '谢先生', 52, 'bj-dongcheng', '在外地工作，父母留在东城老房子里。', '谢奶奶', 79),
  F('tangNs', '唐女士', 46, 'bj-haidian', '中学老师，工作日抽不开身，想找人陪妈妈读读报。', '唐姥姥', 84),
  F('zengXs', '曾先生', 41, 'bj-chaoyang', '父亲刚学会用手机，总想有人再教几招。', '曾爷爷', 76),
  F('panNs', '潘女士', 50, 'bj-haidian', '母亲爱打麻将，可老牌友们搬走了好几个。', '潘奶奶', 81),

  // ---- Community members (5) ----
  M('zhengDj', '郑大姐', 55, 'bj-haidian', '社区志愿者，活动室的钥匙一半时间在她兜里。'),
  M('luShu', '卢叔', 60, 'bj-haidian', '刚退休，拿着相机到处拍，最爱拍街坊的笑脸（拍之前都会先问）。'),
  M('zhongLs', '钟老师', 58, 'bj-haidian', '社区图书角的志愿管理员，组织每周读书会。'),
  M('jiaXw', '贾晓雯', 34, 'bj-haidian', '住在王阿姨楼上，带着一个四岁的女儿。'),
  M('weiSf', '魏师傅', 63, 'bj-xicheng', '修自行车修了半辈子，街坊有啥坏了都找他。'),
];

/** Who acts: an NPC key or a principal key. */
export type Actor = string;

export type PostSpec = {
  by: Actor;
  t: number;
  body: string;
  /** an approved catalogue photograph the author may attach (non-identifiable scenery only). */
  media?: string;
  /** relative popularity, used for the deterministic like count. */
  pop: 1 | 2 | 3;
  comments?: { by: Actor; body: string; reply?: number; lag?: number }[];
};

export const LAKE_PHOTO = 'ma-5e6f708192a3b4c5';

export const POSTS: readonly PostSpec[] = [
  { by: 'liuJg', t: 0, pop: 3, body: '今天在小区棋摊连赢三盘，旁边的小伙子说我是“人形棋谱”。其实就是下得多，五十年了，哪步臭棋没走过。', comments: [{ by: 'ziHan', body: '刘老师下回让我观战！我爷爷也说当头炮不能乱用 😄' }, { by: 'tianGq', body: '老刘，明天老地方，我非得扳回一局。' }, { by: 'liuJg', body: '来呗，让你一个马。', reply: 1 }] },
  { by: 'yiZhou', t: 0, pop: 2, body: '整理了一下这学期帮长辈调手机最常遇到的三件事：字太小、铃声太轻、不小心开了飞行模式。前两个设置一次就好，第三个……要多讲几遍 😂', comments: [{ by: 'huangLh', body: '飞行模式那个我也中过招，半天没人给我打电话还纳闷呢。' }, { by: 'zengXs', body: '收藏了，周末回家给我爸检查一遍。' }] },
  { by: 'fengYm', t: 1, pop: 3, body: '包了一锅白菜猪肉馅饺子，一个人吃不完，给楼上楼下都送了点。邻居家小孩说比超市的好吃，我高兴了一整天。', comments: [{ by: 'jiaXw', body: '冯阿姨的饺子我闺女吃了八个！谢谢阿姨～' }, { by: 'yiFan', body: '阿姨调馅有什么诀窍吗？我包的总是一咬一包水。' }, { by: 'fengYm', body: '白菜先用盐杀一下水，挤干了再拌，下回教你。', reply: 1 }, { by: 'wang', body: '老冯手艺没得说，上回那锅韭菜馅的我还惦记着呢。' }] },
  { by: 'wuXy', t: 2, pop: 2, body: '早上公园冷，队里来了一半人。跳完两支曲子，大家围着保温杯聊了半小时，比跳舞还热闹。', comments: [{ by: 'xiaoMan', body: '吴阿姨，周六我想去跟着学一支！' }, { by: 'wuXy', body: '欢迎欢迎，站最后一排跟着比划就行。', reply: 0 }] },
  { by: 'zhiXia', t: 3, pop: 2, body: '陪一位奶奶在公园晒太阳，她教我分辨喜鹊和灰喜鹊。我在北京住了三年，今天才知道它们不一样。', comments: [{ by: 'jiaShu', body: '灰喜鹊尾巴是蓝灰色的，叫声也更碎一点～' }, { by: 'luShu', body: '下回碰见了我给拍下来，放大了看更清楚。' }] },
  { by: 'gaoM', t: 4, pop: 1, body: '今天报纸上有篇讲老字号的文章，看完想起年轻时排版熬夜的日子。那时候铅字一个一个捡，现在手机一划就是一屏。', comments: [{ by: 'suNian', body: '高爷爷，有机会想听您讲讲排版的故事，我们新闻课正好学到这里。' }] },
  { by: 'lin', t: 5, pop: 3, body: '社区活动室这周排期：周二上午手机小课堂，周四下午读书会，周六下午麻将交流。都是街坊自己组织的，来了就是客 🙂', comments: [{ by: 'zhengDj', body: '周二我开门，八点半就有热水了。' }, { by: 'maSz', body: '周六的麻将我包场了哈哈，谁来谁坐。' }, { by: 'huangLh', body: '手机小课堂我报名！' }] },
  { by: 'nuo', t: 5, pop: 2, body: '给一位奶奶读了半小时报纸，读到菜价那段，她一边听一边算账，比我算得还快。', comments: [{ by: 'gaoM', body: '老人家对数字敏感，这是过日子过出来的本事。' }, { by: 'tangNs', body: '我妈也爱听人读报，就是我工作日实在抽不出时间。' }] },
  { by: 'sunGl', t: 6, pop: 3, body: '窗台的君子兰今年开了两朵，孙女在视频里说“奶奶的花比照片还好看”。写了一幅“花好月圆”贴在旁边。', comments: [{ by: 'keXin', body: '孙奶奶的字好有力气！想向您请教中锋怎么运笔。' }, { by: 'sunGl', body: '随时来，咱俩一块儿磨墨。', reply: 0 }, { by: 'li', body: '我妈也养君子兰，回头让她跟您学学怎么让它开花。' }] },
  { by: 'haoRan', t: 7, pop: 2, media: LAKE_PHOTO, body: '傍晚湖边的光特别软，散步的爷爷奶奶都在拍。我教了两位用“人像模式”，他们拍得比我还有感觉。', comments: [{ by: 'luShu', body: '这光确实好，冬天的晚霞就是比夏天干净。' }, { by: 'gaoM', body: '人像模式在哪？下回也教教我。' }] },
  { by: 'maSz', t: 8, pop: 3, body: '今儿下午打了四圈，胡了个清一色，把老姐妹们都看傻了。手气这东西，说来就来。', comments: [{ by: 'wang', body: '老马今天是真神了，我在旁边看得手心冒汗。' }, { by: 'siYuan', body: '马奶奶下回带带我，我总是不知道该打哪张。' }, { by: 'maSz', body: '多看少打，看多了就明白了。', reply: 1 }, { by: 'panNs', body: '我妈听说了也想来，她以前的牌友都搬走了。' }] },
  { by: 'chen', t: 9, pop: 3, body: '这学期最大的收获：知道了“陪伴”不是我去帮长辈做什么，而是一起度过一段时间。有时候一句话都不说，一起看看窗外也挺好。', comments: [{ by: 'zhou', body: '同感，最开始总想着要找话题，后来发现安静也不尴尬。' }, { by: 'li', body: '我妈说跟你聊天不累，这就是最好的评价了。' }, { by: 'zhiXia', body: '“一起度过一段时间”，记下了。' }] },
  { by: 'guoZh', t: 10, pop: 1, body: '把楼下老张的收音机修好了，换了个电位器。现在的年轻人都用手机听，可我还是觉得收音机的声音更暖和。', comments: [{ by: 'weiSf', body: '老郭这手艺没丢！下回我那台老座钟也找您看看。' }] },
  { by: 'xiaoMan', t: 11, pop: 2, body: '第一次跟广场舞队跳完整一支，阿姨们说我“腰比她们还硬”😂 下周继续，争取不站最后一排。', comments: [{ by: 'wuXy', body: '进步很大了！多来几次就放开了。' }, { by: 'zhiXia', body: '哈哈哈哈我也想去，但怕被说更硬。' }] },
  { by: 'jiaXw', t: 12, pop: 2, body: '闺女今天跟楼下王阿姨学了一首老童谣，“小板凳儿，摆一排”，回家唱了一晚上。现在小孩能跟老人多待会儿，挺好的。', comments: [{ by: 'wang', body: '小丫头记性真好，唱一遍就会了。下回教她“拉大锯，扯大锯”。' }, { by: 'zhengDj', body: '这首我小时候也唱过，好多年没听到了。' }] },
  { by: 'siYuan', t: 13, pop: 1, body: '研究生课题做到一半卡住了，去公园看大爷们下棋，看了一下午，脑子反而清楚了。', comments: [{ by: 'liuJg', body: '下棋和做题一个道理，先别急着走，看清楚了再落子。' }] },
  { by: 'wang', t: 14, pop: 3, body: '跟小区里几个老姐妹说了这个平台，她们都问能不能也找个大学生陪着学手机。我说你们先跟我一块儿去活动室看看。', comments: [{ by: 'maSz', body: '我先说好，学手机可以，麻将不能少。' }, { by: 'chen', body: '阿姨您现在都成“推广大使”了 😄' }, { by: 'huangLh', body: '算我一个！' }] },
  { by: 'xuXs', t: 15, pop: 2, body: '出差在外，最惦记的是我妈。这个月开始每周有个学生去陪她聊天，她在电话里讲了好多新鲜事，连楼下花坛换了什么花都告诉我。', comments: [{ by: 'li', body: '特别理解，我也是常年不在家，听到我妈声音开心就放心了。' }, { by: 'ziMo', body: '能做这样的陪伴感觉很有意义。' }] },
  { by: 'jiaShu', t: 16, pop: 2, body: '公园里那棵老槐树大概有一百多岁了，树皮上有一道很深的疤。一位爷爷告诉我，那是他小时候爬树摔下来时拽的。不知道是不是真的，但我信了。', comments: [{ by: 'yangDh', body: '老槐树都有故事。东城那几棵我送信时天天路过，跟老朋友似的。' }, { by: 'haoRan', body: '这棵我拍过！下回一起去？' }] },
  { by: 'huangLh', t: 17, pop: 3, body: '今天自己用手机买了菜，还用了优惠券！孙子知道后给我发了个大拇指，我得意了一晚上。', comments: [{ by: 'yiZhou', body: '黄阿姨太厉害了，优惠券这一步很多人都卡住。' }, { by: 'zengXs', body: '我爸要是能学到这个程度就好了。' }, { by: 'huangLh', body: '多练练就行，我也是练了好几回。', reply: 1 }] },
  { by: 'keXin', t: 18, pop: 2, body: '周末社区书法课来了一位八十岁的爷爷，说年轻时写过，三十年没碰笔了。第一笔下去手有点抖，写到第三张，横已经很稳了。', comments: [{ by: 'sunGl', body: '手上的功夫不会忘，只是睡着了。' }, { by: 'zhongLs', body: '下次读书会也欢迎爷爷来坐坐。' }] },
  { by: 'zhou', t: 19, pop: 2, body: '陪一位爷爷在公园走了一圈，他每走到一个长椅都要坐一会儿，讲一段年轻时的事。一圈走了一个半小时，我听了七个故事。', comments: [{ by: 'chen', body: '我也有一个“故事长椅”，每次都在同一个地方讲同一个人 😄' }, { by: 'jiaShu', body: '公园的长椅都是有故事的。' }] },
  { by: 'zhongLs', t: 20, pop: 2, body: '本周读书会读的是《城南旧事》。有位阿姨读到“爸爸的花儿落了”那段，停了很久。散场时大家都没说话，但好像都懂。', comments: [{ by: 'nuo', body: '这本我中学读的时候没太懂，现在再读完全不一样。' }, { by: 'gaoM', body: '好书要隔几十年再读一遍。' }, { by: 'tangNs', body: '想带我妈一起来，她以前最爱读林海音。' }] },
  { by: 'yangDh', t: 21, pop: 2, body: '东城的胡同我走了三十多年，现在门牌换了，人也换了好多。可每次走过，还是能想起谁家院里有棵枣树，谁家门口拴着条大黄狗。', comments: [{ by: 'qing', body: '杨爷爷，下次带我们走一圈好不好？我想把这些都记下来。' }, { by: 'suNian', body: '这些记忆太珍贵了。' }, { by: 'yangDh', body: '好啊，等天暖和点。', reply: 0 }] },
  { by: 'yuTong', t: 22, pop: 1, body: '教太姥姥说“good morning”，她现在每天早上视频都先来一句，发音比我还标准（大概）。', comments: [{ by: 'heNs', body: '好可爱！我也想让我爸学两句。' }] },
  { by: 'panNs', t: 22, pop: 1, body: '我妈以前每周三下午雷打不动打麻将，老牌友搬走以后就闷在家里。想问问附近有没有固定的牌局？', comments: [{ by: 'maSz', body: '来我们活动室！周六下午，人多着呢。' }, { by: 'lin', body: '周六下午活动室有麻将交流，欢迎阿姨来。' }] },
  { by: 'weiSf', t: 23, pop: 1, body: '今天给一个大学生修车，她说骑了三年没打过气。我说姑娘，车也是要人陪的。', comments: [{ by: 'zhiXia', body: '哈哈哈哈魏师傅说的是我吗？' }, { by: 'luShu', body: '魏师傅金句频出。' }] },
  { by: 'yiFan', t: 24, pop: 2, body: '按冯阿姨教的方法包了饺子，白菜先杀水，果然不出汤了！室友说比食堂的强一百倍。', comments: [{ by: 'fengYm', body: '一次就成了，孩子有天分！' }, { by: 'jiaXw', body: '哈哈学到了，我也试试。' }] },
  { by: 'tianGq', t: 25, pop: 2, body: '晚上在家唱了一段《空城计》，嗓子没以前亮了，可是那股劲儿还在。老伴说我比电视里那位还投入。', comments: [{ by: 'liuJg', body: '老田唱戏比下棋强 😄' }, { by: 'yangDh', body: '下回在活动室来一段，大伙儿捧场。' }] },
  { by: 'li', t: 26, pop: 2, body: '周末视频的时候，我妈给我看了她新学的手机拍照，构图居然有模有样。她说是陪她的同学教的，“横着拿，把人放在一边”。', comments: [{ by: 'haoRan', body: '三分法！奶奶学得真快。' }, { by: 'xuXs', body: '这种小变化最让人开心。' }] },
  { by: 'qing', t: 27, pop: 1, body: '陪一位奶奶去钟鼓楼广场坐了坐，她说年轻时在这儿看过露天电影。那时候大家都自己带板凳。', comments: [{ by: 'yangDh', body: '对，那时候放《地道战》，人挤得满满的。' }] },
  { by: 'zengXs', t: 28, pop: 1, body: '我爸学会了用手机看天气预报，现在每天早上第一件事就是给我发一句“明天降温，多穿点”。我都三十多了 😂', comments: [{ by: 'yuHang', body: '这是爸爸的新技能，也是新爱好。' }, { by: 'li', body: '我妈也是，天天给我转发天气。' }] },
  { by: 'zhengDj', t: 29, pop: 2, body: '活动室的暖气今天修好了，周二的手机课可以正常上。感谢魏师傅帮忙找人。', comments: [{ by: 'weiSf', body: '小事一桩。' }, { by: 'yiZhou', body: '太好了，周二我带新的练习卡片过去。' }] },
  { by: 'suNian', t: 30, pop: 2, body: '采访作业找了社区里一位退休的排版师傅，他讲了怎么一个字一个字地捡铅字。我问他累不累，他说“累，但那时候的字都是有分量的”。', comments: [{ by: 'gaoM', body: '小苏写得好，比我讲的还生动。' }, { by: 'nuo', body: '“字是有分量的”，这句太好了。' }] },
  { by: 'chen', t: 31, pop: 2, body: '刘老师今天在棋摊上指点了我两步，原来我一直把马跳错方向……下了十几年棋，今天才算入门。', comments: [{ by: 'liuJg', body: '孺子可教，下周再来。' }, { by: 'ziHan', body: '小陈也来棋摊啦！下次一起。' }] },
  { by: 'jingYi', t: 32, pop: 1, body: '周末回丰台，陪楼下的爷爷整理了一下手机相册，删了两千多张重复的截图。他说手机终于不“卡”了。', comments: [{ by: 'guoZh', body: '截图都是我按错键截的，谢谢小韩。' }] },
  { by: 'gaoM', t: 33, pop: 1, body: '学会了把报纸上的字放大来看，不用找老花镜了。年轻人发明的东西，确实方便。', comments: [{ by: 'yuHang', body: '高爷爷可以试试手机的“放大镜”功能，拍菜单也好用。' }] },
  { by: 'luShu', t: 34, pop: 2, media: LAKE_PHOTO, body: '下午去湖边拍了一组，碰上一群大学生陪老人散步。年轻人走得慢，老人走得快，倒挺合拍的。', comments: [{ by: 'zhiXia', body: '我们就是那群走得慢的 😄' }, { by: 'wuXy', body: '好看！冬天的湖就是安静。' }] },
  { by: 'heNs', t: 35, pop: 1, body: '倒了一周夜班，终于休息。回家看我爸，他跟我讲了一个小时最近陪他的同学有多“懂事”。我听着挺放心的。', comments: [{ by: 'xuXs', body: '辛苦了，好好休息。' }, { by: 'tangNs', body: '同为忙碌的家属，握个手。' }] },
  { by: 'zhou', t: 36, pop: 2, body: '期末前最后一次去社区，一位奶奶塞给我一把糖，说“考试顺利”。拿着糖站在楼道里，突然有点想家。', comments: [{ by: 'chen', body: '期末加油！考完我们一起去活动室。' }, { by: 'fengYm', body: '孩子们考完试来家里吃饺子。' }] },
  { by: 'lin', t: 37, pop: 2, body: '统计了一下，这个月活动室办了八场小活动，来得最勤的是马奶奶和黄阿姨。下个月想加一场书法交流，大家有兴趣吗？', comments: [{ by: 'keXin', body: '我可以来带！笔墨纸都可以准备。' }, { by: 'sunGl', body: '算我一个。' }, { by: 'maSz', body: '书法我不行，我负责鼓掌。' }] },
  { by: 'ziHan', t: 38, pop: 1, body: '今天陪一位爷爷下棋，他赢了我三盘，临走说“你让着我呢吧”。我真没让，是真下不过。', comments: [{ by: 'tianGq', body: '这才是真心话。' }] },
  { by: 'wang', t: 39, pop: 2, body: '天冷了，在家用手机跟小林学了个新本事：给照片加文字。第一张就发给孙子了，写的是“好好吃饭”。', comments: [{ by: 'lin', body: '阿姨学得真快！' }, { by: 'jiaXw', body: '哈哈哈很有奶奶风格。' }] },
  { by: 'xieXs', t: 39, pop: 1, body: '在外地看到老家东城的照片，胡同里的雪景，一下子想起小时候。周末给爸妈打电话，他们说最近有学生陪着在附近遛弯，挺好。', comments: [{ by: 'qing', body: '东城的雪景确实好看。' }] },
  { by: 'tangNs', t: 40, pop: 1, body: '给我妈约了每周一次的读报，她说比起新闻，更喜欢听读报的同学讲学校里的事。看来她要的是聊天，不是读报 😄', comments: [{ by: 'nuo', body: '读报只是个开头，聊天才是正题～' }] },
];

/** Conversations: `from` sends the request (first message); `to` accepts; then the lines alternate as written. */
export type ConversationSpec = { from: Actor; to: Actor; t: number; lines: [Actor, string][]; pending?: boolean };

export const CONVERSATIONS: readonly ConversationSpec[] = [
  // ---- With the principal personas ----
  {
    from: 'liuJg',
    to: 'chen',
    t: 30,
    lines: [
      ['liuJg', '小陈，今天棋摊上那两步记住没有？马走日，先看有没有别腿。'],
      ['chen', '记住了刘老师！回宿舍又摆了一遍，确实是我一直别着腿走。'],
      ['liuJg', '下棋最怕想当然。你周三下午有空吗？我那儿有本旧棋谱，借你看看。'],
      ['chen', '周三下午有课，四点以后可以，我去小区找您？'],
      ['liuJg', '四点半吧，我在棋摊等你。'],
      ['chen', '好嘞，谢谢刘老师！我带两个橘子过去。'],
      ['liuJg', '人来就行，带啥橘子。'],
    ],
  },
  {
    from: 'yiZhou',
    to: 'chen',
    t: 6,
    lines: [
      ['yiZhou', '小陈，听说你在教长辈用视频通话，你一般怎么讲“切换前后摄像头”？我讲了好几遍都没讲明白。'],
      ['chen', '我会先让阿姨把手机对着自己，再按那个“转圈”的按钮，看画面变成对面的东西，一下就明白了。'],
      ['yiZhou', '先让她看到变化，再讲按钮，这个顺序好！'],
      ['chen', '对，先看结果再记操作。我还做了几张小卡片，放大字号的那种，需要的话发你一份。'],
      ['yiZhou', '要要要，周二活动室的课我也去帮忙。'],
      ['chen', '那周二见～'],
    ],
  },
  {
    from: 'maSz',
    to: 'wang',
    t: 9,
    lines: [
      ['maSz', '老王，今儿那把清一色你看见没？'],
      ['wang', '看见了，我手心都出汗了。你最后那张八万摸得可真准。'],
      ['maSz', '运气运气。周六还来不？潘家那闺女说她妈也想来。'],
      ['wang', '来！多一个人热闹。我让小林把活动室的桌子多摆一张。'],
      ['maSz', '行，我带瓜子。'],
      ['wang', '我带茶叶，上回孙子寄来的那包。'],
      ['maSz', '好嘞，就这么定了。'],
    ],
  },
  {
    from: 'fengYm',
    to: 'wang',
    t: 2,
    lines: [
      ['fengYm', '王姐，饺子吃了没？给你放门口了。'],
      ['wang', '吃了吃了，还热乎着呢。你这白菜馅调得真鲜。'],
      ['fengYm', '我放了点虾皮。下回包韭菜的，你来帮我擀皮。'],
      ['wang', '行啊，我擀皮你包，咱俩一会儿就一大盖帘。'],
      ['fengYm', '对了，你那个手机怎么发语音？我想给闺女发，老是发出去一半。'],
      ['wang', '按住说话，说完了再松手，别着急松。我也是练了好几回。'],
      ['fengYm', '原来是我松早了，我再试试。'],
      ['wang', '不会就喊我，我上楼教你。'],
    ],
  },
  {
    from: 'xuXs',
    to: 'li',
    t: 16,
    lines: [
      ['xuXs', '李女士您好，看到您的帖子，我也是常年在外地，母亲一个人住在西城。想请教一下您是怎么开始安排陪伴的？'],
      ['li', '您好！我一开始也犹豫，后来先约了一次聊天，让我妈自己感受一下。她觉得合得来，才定下每周一次。'],
      ['xuXs', '先试一次，这个思路好。我妈比较内向，怕她不习惯。'],
      ['li', '可以先选在家附近的公共场所，比如社区活动室，长辈会更放松一些。'],
      ['xuXs', '有道理。您觉得多长时间合适？'],
      ['li', '我们一开始是一个半小时，现在是两个小时。时间太短刚聊开就结束了。'],
      ['xuXs', '明白了，谢谢您！我这周就试着发一个。'],
      ['li', '不客气，有问题随时问。祝阿姨聊得开心。'],
    ],
  },
  {
    from: 'tangNs',
    to: 'li',
    t: 27,
    lines: [
      ['tangNs', '李女士，我也是给家里老人约陪伴的。想问问您，读报的话一般选什么时段比较好？'],
      ['li', '我妈习惯下午三点以后，睡完午觉精神最好。您家老人作息怎么样？'],
      ['tangNs', '我妈早上起得早，上午精神好，下午容易犯困。'],
      ['li', '那就约上午吧。可以在需求里写清楚“上午九点到十一点”，同学们会按这个来报名。'],
      ['tangNs', '好的，谢谢！'],
    ],
  },
  {
    from: 'zhiXia',
    to: 'zhou',
    t: 4,
    lines: [
      ['zhiXia', '小周，上周说的公园太极，这周六还去吗？'],
      ['zhou', '去！不过我上次腿酸了三天，这次打算先热身。'],
      ['zhiXia', '哈哈我也是。听说吴阿姨她们跳完舞也在那边，正好认识一下。'],
      ['zhou', '好啊，七点半公园东门见？'],
      ['zhiXia', '七点半太早了……八点行不行？'],
      ['zhou', '行，八点，东门。'],
    ],
  },
  {
    from: 'huangLh',
    to: 'zhou',
    t: 18,
    lines: [
      ['huangLh', '小周同学，我今天自己用手机买菜了！'],
      ['zhou', '黄阿姨太棒了！优惠券也用上了吗？'],
      ['huangLh', '用上了，省了好几块呢。就是结账前那个确认页面，我看了半天才敢点。'],
      ['zhou', '谨慎是对的，看清楚金额再确认就行。有不认识的页面就先别点，问问家里人。'],
      ['huangLh', '记住了。下回教我怎么看物流？'],
      ['zhou', '没问题，下次去活动室的时候教您。'],
      ['huangLh', '好，我给你留块点心。'],
    ],
  },
  {
    from: 'zhengDj',
    to: 'lin',
    t: 5,
    lines: [
      ['zhengDj', '小林，周二活动室的钥匙在我这儿，我八点半去开门烧水。'],
      ['lin', '辛苦郑大姐！暖气那边魏师傅说今天下午来看。'],
      ['zhengDj', '那就好，上周冻得大家手都伸不出来。'],
      ['lin', '修好了我在社区里发个通知。'],
      ['zhengDj', '行。周六麻将那边马奶奶说要多摆一张桌子。'],
      ['lin', '收到，我周五下午去摆。'],
    ],
  },
  {
    from: 'zhongLs',
    to: 'lin',
    t: 19,
    lines: [
      ['zhongLs', '小林，下周读书会想读《城南旧事》后半本，能帮我在社区里说一声吗？'],
      ['lin', '没问题钟老师！要不要我把时间也写上，周四下午两点半？'],
      ['zhongLs', '对，两点半。图书角还有六本，不够的我从家里拿。'],
      ['lin', '好，我顺便问问有没有同学愿意来帮着读，有几位阿姨眼睛不太方便。'],
      ['zhongLs', '那太好了，许诺那孩子读得好。'],
      ['lin', '我去问问她。'],
    ],
  },
  {
    from: 'jiaXw',
    to: 'wang',
    t: 13,
    lines: [
      ['jiaXw', '王阿姨，我闺女回来唱了一晚上您教的童谣，谢谢您！'],
      ['wang', '小丫头聪明，一遍就会。'],
      ['jiaXw', '她明天还想下楼找您玩，会不会打扰您？'],
      ['wang', '不打扰，下午我都在家。正好我新学了给照片加字，让她帮我挑照片。'],
      ['jiaXw', '哈哈好，那我三点带她下去。'],
    ],
  },
  {
    from: 'nuo',
    to: 'li',
    t: 24,
    lines: [
      ['nuo', '李女士您好，我是许诺，在社区读书会帮着读书。听小林说李奶奶也喜欢听人念书？'],
      ['li', '是的，她特别喜欢老舍的书，就是眼睛不太好，自己看费劲。'],
      ['nuo', '我正好在读《四世同堂》，如果奶奶愿意，可以通过平台约个时间，我去给她念一段。'],
      ['li', '太好了，我这周发个需求，你看到了可以报名。'],
      ['nuo', '好的，我留意一下！'],
    ],
  },
  {
    from: 'tianGq',
    to: 'chen',
    t: 37,
    pending: true,
    lines: [['tianGq', '小陈同学，听老刘说你在学棋。我这儿缺个陪练，周末有空的话一起下两盘？']],
  },
  {
    from: 'panNs',
    to: 'wang',
    t: 23,
    lines: [
      ['panNs', '王阿姨您好，听马阿姨说周六活动室有麻将，我妈想去，方便吗？'],
      ['wang', '方便方便，欢迎来！下午两点开始，来早了先喝茶。'],
      ['panNs', '太感谢了，她好久没这么高兴了。'],
      ['wang', '老姐妹就得多聚聚，别闷在家里。'],
    ],
  },

  // ---- Between NPCs ----
  {
    from: 'ziHan',
    to: 'liuJg',
    t: 1,
    lines: [
      ['ziHan', '刘老师好，我是周子涵，上次在棋摊旁边看您下棋的学生。想请教一下，开局总被人当头炮压着打怎么办？'],
      ['liuJg', '屏风马对当头炮，稳。先把两个马跳出来，别急着出车。'],
      ['ziHan', '我总是忍不住先出车……'],
      ['liuJg', '年轻人都这样。下回来棋摊，我摆给你看。'],
      ['ziHan', '谢谢刘老师！周末下午我去。'],
      ['liuJg', '好，带上本子。'],
      ['ziHan', '一定！'],
    ],
  },
  {
    from: 'keXin',
    to: 'sunGl',
    t: 7,
    lines: [
      ['keXin', '孙奶奶好，看到您写的“花好月圆”，特别喜欢。想问问您平时用什么纸？'],
      ['sunGl', '我用的是半生熟的宣纸，写小楷用熟一点的。你是写行书还是楷书？'],
      ['keXin', '我写楷书多一些，行书还在练。'],
      ['sunGl', '楷书底子打好了，行书自然就顺了。周末来我家，我送你几张好纸。'],
      ['keXin', '太谢谢奶奶了！我周六上午去社区上完课就过去，可以吗？'],
      ['sunGl', '行，我泡好茶等你。'],
      ['keXin', '那我带点我们学校门口的糕点给您尝尝。'],
      ['sunGl', '好孩子。'],
    ],
  },
  {
    from: 'suNian',
    to: 'gaoM',
    t: 5,
    lines: [
      ['suNian', '高爷爷您好，我是新闻专业的学生苏念。看到您说以前做排版，能请您讲讲那时候的工作吗？我们有个采访作业。'],
      ['gaoM', '可以啊，好多年没人问我这些了。'],
      ['suNian', '太好了！您方便的话，周四下午在社区活动室聊一会儿？'],
      ['gaoM', '周四下午读书会，我本来就要去，早点到就行。'],
      ['suNian', '那我两点到，提前半小时，不耽误读书会。'],
      ['gaoM', '好，我把以前的一块铅字带给你看看。'],
      ['suNian', '真的吗！太期待了。'],
      ['gaoM', '就剩那一块了，留着当个念想。'],
      ['suNian', '我一定好好写。'],
    ],
  },
  {
    from: 'qing',
    to: 'yangDh',
    t: 22,
    lines: [
      ['qing', '杨爷爷好，我是蒋晴，在东城长大的。看了您写胡同的帖子特别感动。'],
      ['yangDh', '小姑娘也是东城的？哪条胡同？'],
      ['qing', '小时候住在交道口那边，后来搬走了。'],
      ['yangDh', '交道口那一片我送了十几年信。你们家是不是门口有个石墩子？好多家都有。'],
      ['qing', '有！我小时候老坐在上面吃冰棍。'],
      ['yangDh', '那就是了。等天暖和，我带你们走一圈，讲讲哪家原来住的谁。'],
      ['qing', '太好了，我拿本子记下来。'],
    ],
  },
  {
    from: 'yiFan',
    to: 'fengYm',
    t: 2,
    lines: [
      ['yiFan', '冯阿姨好，我是曹一凡，就是问饺子出汤的那个学生。'],
      ['fengYm', '哦哦记得，白菜杀水试了没？'],
      ['yiFan', '还没，这周末试。盐放多少合适？'],
      ['fengYm', '一棵白菜一小勺盐，腌十分钟，用纱布挤，挤得越干越好。'],
      ['yiFan', '记下了！肉馅要不要放点水？'],
      ['fengYm', '要，分三次打进去，顺着一个方向搅，馅就嫩。'],
      ['yiFan', '原来还有这么多讲究，谢谢阿姨！'],
      ['fengYm', '包好了拍个照给我看看。'],
    ],
  },
  {
    from: 'xiaoMan',
    to: 'wuXy',
    t: 3,
    lines: [
      ['xiaoMan', '吴阿姨好，我是周六想去跳舞的唐小满。需要准备什么吗？'],
      ['wuXy', '穿双软底鞋就行，别穿皮鞋。早上冷，多穿点，跳热了再脱。'],
      ['xiaoMan', '好的！几点到合适？'],
      ['wuXy', '七点四十，先跟大伙儿压压腿。'],
      ['xiaoMan', '收到，我定个闹钟。'],
      ['wuXy', '来了就站我后面，跟着我比划。'],
    ],
  },
  {
    from: 'heNs',
    to: 'zhiXia',
    t: 14,
    lines: [
      ['heNs', '宋同学你好，看你的介绍说喜欢陪老人散步。我父亲住海淀，平时爱在小区附近走走。'],
      ['zhiXia', '何女士您好！我周末上午都有空，散步聊天都可以。'],
      ['heNs', '他耳朵稍微有点背，说话要大声一点，你介意吗？'],
      ['zhiXia', '不介意，我奶奶也是，我习惯了，说慢一点、看着他说就好。'],
      ['heNs', '那太好了，我这两天在平台上发个需求。'],
      ['zhiXia', '好的，看到了我就报名。'],
      ['heNs', '谢谢你！'],
    ],
  },
  {
    from: 'zengXs',
    to: 'yuHang',
    t: 12,
    lines: [
      ['zengXs', '方同学你好，我爸住朝阳，刚学会用手机看天气，现在特别有劲头，想再学点别的。'],
      ['yuHang', '曾先生好！叔叔想学什么？视频通话、拍照、听戏都可以。'],
      ['zengXs', '他最想学的是用手机听评书。'],
      ['yuHang', '这个简单，装一个音频软件，我教他怎么搜和收藏。'],
      ['zengXs', '太好了，你周末上午方便吗？'],
      ['yuHang', '周六上午可以，在小区附近的公共场所见面就行。'],
      ['zengXs', '好，我发个需求，你报名。'],
      ['yuHang', '好的，没问题。'],
    ],
  },
  {
    from: 'siYuan',
    to: 'maSz',
    t: 10,
    lines: [
      ['siYuan', '马奶奶好，我是梁思远，就是想跟您学打牌的那个研究生。'],
      ['maSz', '记得记得。你周六下午来活动室，先在旁边看两圈。'],
      ['siYuan', '好嘞！看的时候能问问题吗？'],
      ['maSz', '能，但别在人家听牌的时候问，那时候脾气都不好。'],
      ['siYuan', '哈哈哈记住了。'],
      ['maSz', '带点零食来，牌桌上饿得快。'],
    ],
  },
  {
    from: 'jingYi',
    to: 'guoZh',
    t: 31,
    lines: [
      ['jingYi', '郭爷爷，手机用着还顺吗？'],
      ['guoZh', '顺多了！以前打开相册要等半天。'],
      ['jingYi', '那就好。以后截图不小心按到了，可以马上删掉，就不会攒那么多了。'],
      ['guoZh', '可我也不知道怎么就截上了。'],
      ['jingYi', '是侧面两个键一起按了，拿手机的时候手别捏太紧就行。'],
      ['guoZh', '原来是这么回事，我还以为手机坏了。'],
      ['jingYi', '下周末回来再帮您看看。'],
      ['guoZh', '好，来了我给你修修那个耳机。'],
    ],
  },
  {
    from: 'luShu',
    to: 'haoRan',
    t: 8,
    lines: [
      ['luShu', '小郑，你那张湖边的照片用的什么设置？'],
      ['haoRan', '卢叔好！就是手机，光好的时候不用调什么，把亮度往下拉一点就行。'],
      ['luShu', '往下拉？我一直以为要拉亮。'],
      ['haoRan', '晚霞拉暗一点颜色才浓。下次一起去湖边拍？'],
      ['luShu', '好啊，周日傍晚？'],
      ['haoRan', '周日傍晚四点半，东门见。'],
      ['luShu', '一言为定。'],
    ],
  },
  {
    from: 'weiSf',
    to: 'guoZh',
    t: 11,
    lines: [
      ['weiSf', '老郭，听说你把老张的收音机修好了？'],
      ['guoZh', '小毛病，换个零件就行。'],
      ['weiSf', '我那台老座钟走着走着就停，你帮我瞅瞅？'],
      ['guoZh', '可能是发条松了，拿来我看看。'],
      ['weiSf', '得嘞，明天给你送去，顺便把你那辆车的链条上上油。'],
      ['guoZh', '那敢情好，咱俩换着修。'],
    ],
  },
  {
    from: 'ziMo',
    to: 'gaoM',
    t: 25,
    lines: [
      ['ziMo', '高爷爷好，我是学社会工作的姚子墨。听说您每天读两份报纸，想请您推荐一下适合我们年轻人读的栏目。'],
      ['gaoM', '副刊。别光看标题，副刊里有好文章。'],
      ['ziMo', '副刊平时确实看得少。'],
      ['gaoM', '慢慢读，一天读一篇，读完了想想作者为什么这么写。'],
      ['ziMo', '谢谢高爷爷，我从明天开始试试。'],
    ],
  },
  {
    from: 'yuTong',
    to: 'heNs',
    t: 23,
    lines: [
      ['yuTong', '何女士您好，看到您说也想让叔叔学两句英语，我可以试试教简单的问候。'],
      ['heNs', '哈哈，我爸肯定说“学这干啥”，不过他嘴硬心软，教了准会学。'],
      ['yuTong', '那我从“早上好”“谢谢”开始，跟聊天一起，不当成上课。'],
      ['heNs', '这个好，就当玩儿。'],
      ['yuTong', '等您发了需求我就报名～'],
    ],
  },
  {
    from: 'jiaShu',
    to: 'zhiXia',
    t: 17,
    lines: [
      ['jiaShu', '知夏，周末一起陪那几位奶奶去公园吗？我顺便给大家认认树。'],
      ['zhiXia', '好啊！上回奶奶教我认鸟，这回你教大家认树，礼尚往来。'],
      ['jiaShu', '哈哈，那我准备几片叶子当道具。'],
      ['zhiXia', '记得带个保温杯，公园里风大。'],
      ['jiaShu', '收到。'],
    ],
  },
  {
    from: 'wuXy',
    to: 'lin',
    t: 15,
    lines: [
      ['wuXy', '小林，元旦想在活动室办个小联欢，广场舞队出两个节目，你看行不行？'],
      ['lin', '太好了吴阿姨！活动室那天下午空着，我先帮您登记上。'],
      ['wuXy', '音响能用吗？上回那个老响，一放就嗡嗡的。'],
      ['lin', '魏师傅说线松了，我请他提前一天来看看。'],
      ['wuXy', '那就好。田大爷说也想唱一段京剧。'],
      ['lin', '那节目单就更热闹了，我做张海报贴在楼道里。'],
      ['wuXy', '海报上写大一点，老人看得清。'],
      ['lin', '放心，字号我按您说的来。'],
    ],
  },
  {
    from: 'heNs',
    to: 'li',
    t: 36,
    lines: [
      ['heNs', '李女士好，看到您上次的帖子，我也是工作忙顾不上家里。想问问您，陪伴之后会收到什么反馈吗？'],
      ['li', '每次结束后能看到这次陪伴的状态，同学一般也会在聊天里说两句老人的情况。'],
      ['heNs', '那挺好，我倒班的时候能看一眼就安心。'],
      ['li', '是的。我还会跟我妈视频，听她自己说，两边一对就放心了。'],
      ['heNs', '有道理，谢谢您！'],
      ['li', '不客气，咱们互相交流。'],
    ],
  },
  {
    from: 'nuo',
    to: 'zhou',
    t: 33,
    lines: [
      ['nuo', '小周，期末周还去社区吗？我在想要不要暂停两周。'],
      ['zhou', '我减到每周一次了，复习太紧。不过跟长辈约好的那次不想取消。'],
      ['nuo', '我也是，答应了奶奶读完那一章。'],
      ['zhou', '那就读完再停，奶奶会记着的。'],
      ['nuo', '嗯！考完一起去活动室吃饺子？冯阿姨说要请大家。'],
      ['zhou', '一言为定。'],
    ],
  },
  {
    from: 'xieXs',
    to: 'qing',
    t: 38,
    pending: true,
    lines: [['xieXs', '蒋同学你好，我父母住在东城，想找人周末陪他们在胡同附近走走，看到你对东城很熟，想先聊几句。']],
  },
];

/**
 * Open requests from the NPC elders (self) and family members (for their relative), dated `day` Beijing days after
 * the demo time at the end of the enrichment. Haidian-heavy for the classroom; spread across categories and prices.
 */
export type RequestSpec = {
  by: Actor;
  day: number;
  /** fixed start time, or a flexible window over `span` days in a band. */
  time?: string;
  window?: { span: number; band: 'morning' | 'afternoon' };
  category: Category;
  place: 'home' | 'public';
  minutes: 60 | 90 | 120 | 180;
  yuan: number;
  text: string;
};

export const REQUESTS: readonly RequestSpec[] = [
  { by: 'liuJg', day: 3, time: '15:00', category: 'chat', place: 'public', minutes: 90, yuan: 80, text: '想找个懂点象棋的同学，在小区棋摊边坐坐，下两盘、聊聊天。' },
  { by: 'maSz', day: 4, time: '14:00', category: 'mahjong', place: 'public', minutes: 120, yuan: 100, text: '活动室周六的牌局还差一位，会打北京麻将就行，输赢不重要。' },
  { by: 'fengYm', day: 5, window: { span: 4, band: 'afternoon' }, category: 'chat', place: 'home', minutes: 90, yuan: 80, text: '一个人在家闷，想找个爱聊家常菜的孩子来坐坐，顺便尝尝我包的饺子。' },
  { by: 'huangLh', day: 3, time: '10:00', category: 'smartphone', place: 'public', minutes: 60, yuan: 60, text: '想学手机上查公交、看物流，最好讲慢一点，我记在本子上。' },
  { by: 'huangLh', day: 10, time: '10:00', category: 'smartphone', place: 'public', minutes: 60, yuan: 60, text: '上次学的查物流忘了一半，想再练一遍，再学学怎么视频给孙子看。' },
  { by: 'heNs', day: 6, time: '09:30', category: 'park_walk', place: 'public', minutes: 90, yuan: 90, text: '父亲耳朵有点背，喜欢在小区附近的公园走走，希望同学说话慢一点、大声一点。' },
  { by: 'tangNs', day: 7, window: { span: 5, band: 'morning' }, category: 'reading', place: 'home', minutes: 90, yuan: 70, text: '母亲上午精神好，想请人读读报纸，聊聊学校里的新鲜事。' },
  { by: 'panNs', day: 8, time: '14:00', category: 'mahjong', place: 'public', minutes: 180, yuan: 150, text: '母亲很爱打麻将，老牌友搬走了，想请同学陪她去社区活动室玩一下午。' },
  { by: 'liuJg', day: 12, time: '15:30', category: 'smartphone', place: 'public', minutes: 60, yuan: 60, text: '想学用手机看棋谱，下载、放大、翻页都还不太会。' },
  { by: 'maSz', day: 15, time: '14:00', category: 'mahjong', place: 'public', minutes: 120, yuan: 100, text: '周六下午打牌，缺人的时候补一位，不会的我教。' },
  { by: 'fengYm', day: 18, time: '10:00', category: 'park_walk', place: 'public', minutes: 60, yuan: 50, text: '天好的时候想去公园溜达一圈，有人说说话走得也快。' },
  { by: 'tangNs', day: 20, time: '09:00', category: 'chat', place: 'home', minutes: 120, yuan: 100, text: '母亲喜欢林海音的书，想找个爱读书的同学陪她聊聊。' },
  { by: 'sunGl', day: 5, time: '14:30', category: 'chat', place: 'home', minutes: 120, yuan: 100, text: '想找个喜欢写字的孩子来家里，一起磨墨写写字、聊聊天。' },
  { by: 'tianGq', day: 9, time: '15:00', category: 'chat', place: 'public', minutes: 90, yuan: 80, text: '想找个愿意听京剧的年轻人，在活动室听我唱两段、聊聊戏。' },
  { by: 'xuXs', day: 6, time: '15:00', category: 'chat', place: 'home', minutes: 90, yuan: 90, text: '母亲一个人住，性格内向，想请同学先来聊一次，看看她喜不喜欢。' },
  { by: 'xuXs', day: 13, time: '15:00', category: 'reading', place: 'home', minutes: 90, yuan: 80, text: '母亲爱听老舍的书，想请人念一段，再陪她说说话。' },
  { by: 'wuXy', day: 4, time: '08:00', category: 'park_walk', place: 'public', minutes: 90, yuan: 70, text: '早上跳完舞想在公园走走，有个年轻人陪着说说话更好。' },
  { by: 'zengXs', day: 7, time: '10:00', category: 'smartphone', place: 'public', minutes: 60, yuan: 60, text: '父亲想学用手机听评书，搜索和收藏都想学会。' },
  { by: 'gaoM', day: 11, window: { span: 6, band: 'afternoon' }, category: 'reading', place: 'public', minutes: 60, yuan: 50, text: '想请同学一起读读报纸副刊，读完聊聊各自的看法。' },
  { by: 'yangDh', day: 9, time: '10:00', category: 'park_walk', place: 'public', minutes: 120, yuan: 100, text: '想在胡同附近走一走，给年轻人讲讲老东城，走累了就坐会儿。' },
  { by: 'xieXs', day: 14, time: '14:00', category: 'chat', place: 'home', minutes: 120, yuan: 100, text: '父母住在东城老房子里，想请同学周末来陪他们聊聊天。' },
  { by: 'guoZh', day: 8, time: '14:00', category: 'smartphone', place: 'home', minutes: 60, yuan: 60, text: '想学用手机听广播，再弄明白怎么不小心就截了图。' },
  { by: 'pengNs', day: 10, time: '09:30', category: 'park_walk', place: 'public', minutes: 90, yuan: 80, text: '公公不太爱出门，想请同学陪他去附近的公园散散步。' },
  { by: 'pengNs', day: 17, window: { span: 4, band: 'afternoon' }, category: 'chat', place: 'home', minutes: 90, yuan: 70, text: '公公以前是司机，爱聊开车走南闯北的事，想找人陪他聊聊。' },
];

/** Follows (who → whom), so the 关注 feed of the principals is not empty. */
export const FOLLOWS: readonly [Actor, Actor][] = [
  ['wang', 'maSz'],
  ['wang', 'fengYm'],
  ['wang', 'huangLh'],
  ['chen', 'liuJg'],
  ['chen', 'yiZhou'],
  ['chen', 'zhiXia'],
  ['li', 'xuXs'],
  ['li', 'tangNs'],
  ['zhou', 'zhiXia'],
  ['zhou', 'huangLh'],
  ['lin', 'zhengDj'],
  ['lin', 'zhongLs'],
  ['ziHan', 'liuJg'],
  ['keXin', 'sunGl'],
  ['suNian', 'gaoM'],
  ['yiFan', 'fengYm'],
  ['xiaoMan', 'wuXy'],
  ['qing', 'yangDh'],
  ['haoRan', 'luShu'],
  ['luShu', 'haoRan'],
];
