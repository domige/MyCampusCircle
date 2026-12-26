'use strict';

const DAY = 86400000;

function seed() {
  const now = Date.now();
  const t = (d) => new Date(now - d * DAY).toISOString();

  const users = [
    {
      id: 'u1', nickname: '林小满', avatar: '🍊', avatarBg: 'linear-gradient(135deg,#F6D7B8,#E7A97C)',
      realName: '林嘉禾', studentNo: '2023****17', school: '南山大学', campus: '东校区',
      college: '中文系', grade: '大二', email: 'linxiaoman@nanshan.edu.cn',
      bio: '把闲置交给下一位喜欢它的人，顺便认识一个同校的人。',
      interests: ['旧书', '胶片', '手冲咖啡', '校园散步'],
      verification: { status: 'verified', email: 'linxiaoman@nanshan.edu.cn', material: '学生证照片.jpg', submittedAt: t(60), reviewedAt: t(59), validUntil: '2027-07-01' },
      exchangeCount: 3, thanksCount: 5, friends: ['u3'],
      messagePolicy: 'all', blocked: [], joinedAt: t(420),
    },
    {
      id: 'u2', nickname: '陈屿', avatar: '🎧', avatarBg: 'linear-gradient(135deg,#CBD9CE,#8FAF9C)',
      realName: '陈屿舟', studentNo: '2021****03', school: '南山大学', campus: '西校区',
      college: '建筑学院', grade: '大四', email: 'chenyu@nanshan.edu.cn',
      bio: '拍照片、做模型、用旧东西。',
      interests: ['模型', '骑行', '摄影', '咖啡'],
      verification: { status: 'verified', email: 'chenyu@nanshan.edu.cn', material: '校园邮箱验证', submittedAt: t(200), reviewedAt: t(199), validUntil: '2026-07-01' },
      exchangeCount: 6, thanksCount: 11, friends: [],
      messagePolicy: 'all', blocked: [], joinedAt: t(730),
    },
    {
      id: 'u3', nickname: '苏念', avatar: '🌿', avatarBg: 'linear-gradient(135deg,#DCEBD8,#A9CBA0)',
      realName: '苏念之', studentNo: '2022****28', school: '南山大学', campus: '东校区',
      college: '新闻传播学院', grade: '大三', email: 'sunian@nanshan.edu.cn',
      bio: '植物、手账、和会写字的人做朋友。',
      interests: ['植物', '手账', '播客', '旧书'],
      verification: { status: 'verified', email: 'sunian@nanshan.edu.cn', material: '学生证照片.jpg', submittedAt: t(300), reviewedAt: t(299), validUntil: '2027-07-01' },
      exchangeCount: 4, thanksCount: 9, friends: ['u1'],
      messagePolicy: 'all', blocked: [], joinedAt: t(600),
    },
    {
      id: 'u4', nickname: '周野', avatar: '🛹', avatarBg: 'linear-gradient(135deg,#F7E0CE,#DEB08B)',
      realName: '周野', studentNo: '2023****55', school: '南山大学', campus: '北校区',
      college: '计算机学院', grade: '大二', email: 'zhouye@nanshan.edu.cn',
      bio: '键盘、桌游、夜跑，东西用得久才舍得换。',
      interests: ['键盘', '桌游', '夜跑'],
      verification: { status: 'verified', email: 'zhouye@nanshan.edu.cn', material: '校园邮箱验证', submittedAt: t(150), reviewedAt: t(149), validUntil: '2027-07-01' },
      exchangeCount: 2, thanksCount: 3, friends: [],
      messagePolicy: 'all', blocked: [], joinedAt: t(360),
    },
    {
      id: 'u5', nickname: '何知', avatar: '📎', avatarBg: 'linear-gradient(135deg,#E3E6EC,#B8C0CF)',
      realName: '何知遥', studentNo: '2025****09', school: '南山大学', campus: '东校区',
      college: '数学学院', grade: '大一', email: 'hezhi@nanshan.edu.cn',
      bio: '刚入学，正在把宿舍收拾成一个家。',
      interests: ['球鞋', '漫画'],
      verification: { status: 'pending', email: 'hezhi@nanshan.edu.cn', material: '录取通知书.jpg', submittedAt: t(1) },
      exchangeCount: 0, thanksCount: 0, friends: [],
      messagePolicy: 'all', blocked: [], joinedAt: t(6),
    },
    {
      id: 'u6', nickname: '顾笙', avatar: '🪴', avatarBg: 'linear-gradient(135deg,#DDEEDD,#9BC49B)',
      realName: '顾笙', studentNo: '2022****41', school: '南山大学', campus: '西校区',
      college: '环境设计学院', grade: '大三', email: 'gusheng@nanshan.edu.cn',
      bio: '扦插狂魔，窗台已经放不下了。',
      interests: ['绿植', '陶艺', '香薰'],
      verification: { status: 'verified', email: 'gusheng@nanshan.edu.cn', material: '学生证照片.jpg', submittedAt: t(260), reviewedAt: t(259), validUntil: '2027-07-01' },
      exchangeCount: 2, thanksCount: 4, friends: [],
      messagePolicy: 'all', blocked: [], joinedAt: t(500),
    },
    {
      id: 'u7', nickname: '白露', avatar: '🎻', avatarBg: 'linear-gradient(135deg,#E8DCE5,#C3A9C0)',
      realName: '白露', studentNo: '2023****66', school: '南山大学', campus: '东校区',
      college: '音乐教育学院', grade: '大二', email: 'bailu@nanshan.edu.cn',
      bio: '拉琴的人，二手乐器都可以聊。',
      interests: ['古典乐', '乐谱', '黑胶'],
      verification: { status: 'verified', email: 'bailu@nanshan.edu.cn', material: '校园邮箱验证', submittedAt: t(120), reviewedAt: t(119), validUntil: '2027-07-01' },
      exchangeCount: 1, thanksCount: 2, friends: [],
      messagePolicy: 'all', blocked: [], joinedAt: t(300),
    },
    {
      id: 'u8', nickname: '罗一', avatar: '🎒', avatarBg: 'linear-gradient(135deg,#E6E1D6,#C0B7A4)',
      realName: '罗一鸣', studentNo: '2024****32', school: '南山大学', campus: '北校区',
      college: '外国语学院', grade: '大二', email: 'luoyi@nanshan.edu.cn',
      bio: '刚认证，先看看大家都在换什么。',
      interests: ['外语书', '羽毛球'],
      verification: { status: 'pending', email: 'luoyi@nanshan.edu.cn', material: '学生证照片.jpg', submittedAt: t(0.4) },
      exchangeCount: 0, thanksCount: 0, friends: [],
      messagePolicy: 'all', blocked: [], joinedAt: t(8),
    },
  ];

  const item = (o) => Object.assign({
    kind: 'item', condition: '9成新', flaws: '', openToOther: true,
    timeSlot: '工作日下午 / 周末上午', campus: '东校区', surprise: false, themeId: null,
    status: 'available', likes: [], favorites: [], comments: [], review: 'approved',
    reportCount: 0, createdAt: t(2),
  }, o);

  const items = [
    item({
      id: 'i1', ownerId: 'u3', title: '旧版《小王子》中英双语', category: '书籍教材',
      condition: '8成新', flaws: '扉页有前主人写的一行日期，其余干净',
      story: '大二冬天在旧书店淘到的，扉页那行日期让我一直舍不得处理它。想让它遇见下一个会读第二遍的人。',
      want: '一本你读过、并且愿意推荐的书', campus: '东校区', createdAt: t(0.3),
      art: { emoji: '📖', from: '#E9D9C6', to: '#D3B393' },
      likes: ['u1', 'u2', 'u4', 'u6'],
      comments: [
        { id: 'cm1', userId: 'u1', text: '扉页的日期好浪漫，我想用一本《夜航西飞》换。', createdAt: t(0.2) },
        { id: 'cm2', userId: 'u4', text: '这本我也读过三遍，帮顶。', createdAt: t(0.1) },
      ],
    }),
    item({
      id: 'i2', ownerId: 'u2', title: '富士一次性胶片相机（未拆封）', category: '电子产品',
      condition: '全新', story: '毕业采风时多买了一台，一直放在抽屉里。希望它去记录别人的夏天。',
      want: '一盆好养的绿植，或者手冲咖啡器具', campus: '西校区', createdAt: t(0.6),
      art: { emoji: '📷', from: '#D6E1D8', to: '#A8BFAF' }, likes: ['u1', 'u3', 'u7'],
      comments: [{ id: 'cm3', userId: 'u7', text: '这个还能买到胶卷吗？', createdAt: t(0.4) }],
    }),
    item({
      id: 'i3', ownerId: 'u4', title: '87 键机械键盘（茶轴）', category: '电子产品',
      condition: '9成新', flaws: '键帽轻微磨损，功能一切正常',
      story: '陪我写完两门课程设计的键盘，换掉是因为搬宿舍桌面放不下了。',
      want: '一盏护眼台灯', campus: '北校区', createdAt: t(1.1),
      art: { emoji: '⌨️', from: '#DCD6E8', to: '#B7ABD3' }, likes: ['u1', 'u2'], comments: [],
    }),
    item({
      id: 'i4', ownerId: 'u2', title: '木柄手冲咖啡壶 600ml', category: '生活用品',
      condition: '8成新', flaws: '壶嘴有一处极小的磕碰，不影响使用',
      story: '在咖啡馆打过工，这是我自己留下的第一把壶。想换给同样喜欢慢慢冲一杯的人。',
      want: '一本建筑画册，或者一盆绿植', campus: '西校区', createdAt: t(1.4), status: 'reserved',
      art: { emoji: '☕', from: '#E3D3C3', to: '#C6A88D' }, likes: ['u1', 'u3', 'u6'],
      comments: [{ id: 'cm4', userId: 'u1', text: '在吗？想用围巾换这把壶。', createdAt: t(1.2) }],
    }),
    item({
      id: 'i5', ownerId: 'u7', title: '尤克里里 23 寸（含琴包）', category: '兴趣好物',
      condition: '8成新', flaws: '琴身背面有一道浅划痕',
      story: '大一社团招新时买的，弹会过三首完整的歌。想让它去一个会常常弹的人手里。',
      want: '任意乐器配件，或一本乐谱', campus: '东校区', createdAt: t(1.8),
      art: { emoji: '🎸', from: '#EFD9C8', to: '#D3A98D' }, likes: ['u3'], comments: [],
    }),
    item({
      id: 'i6', ownerId: 'u6', title: '龟背竹小盆栽（含陶盆）', category: '生活用品',
      condition: '长得很好', flaws: '叶子有一处自然裂口',
      story: '自己扦插的第三棵，长得太快了，宿舍窗台实在放不下。',
      want: '香薰蜡烛，或一本手账本', campus: '西校区', createdAt: t(2.2),
      art: { emoji: '🪴', from: '#DCEBD8', to: '#AFCFA6' }, likes: ['u1', 'u3', 'u7'],
      comments: [{ id: 'cm5', userId: 'u3', text: '这个盆好可爱，我有两本手账。', createdAt: t(1.9) }],
    }),
    item({
      id: 'i7', ownerId: 'u1', title: '冬日羊毛围巾（米白）', category: '衣物鞋包',
      condition: '9成新', flaws: '无', story: '去年织给朋友的，她说颜色不适合她。洗干净一直收着，希望它真的被戴出门一次。',
      want: '一只保温杯，或一本散文集', campus: '东校区', createdAt: t(2.6),
      art: { emoji: '🧣', from: '#F0E4D8', to: '#D6C0A8' }, likes: ['u3', 'u2'], comments: [],
    }),
    item({
      id: 'i8', ownerId: 'u1', title: 'Canon AE-1 胶片相机', category: '电子产品',
      condition: '7成新', flaws: '测光有轻微偏差，其他功能正常',
      story: '在跳蚤市场用两顿饭钱换来的第一台相机，拍完了我大学一半的照片。',
      want: '一台能拍立得的相机，或旧书', campus: '东校区', createdAt: t(9), status: 'exchanged',
      art: { emoji: '🎞️', from: '#E7DFCF', to: '#BCAA88' }, likes: ['u2', 'u3', 'u4', 'u6', 'u7'], comments: [],
    }),
    item({
      id: 'i9', ownerId: 'u4', title: '《数据结构与算法》教材 + 习题册', category: '书籍教材',
      condition: '6成新', flaws: '写满笔记，介意可以只拿习题册',
      story: '考前一个月都靠它活着，现在想把它交给下一个要熬夜的人。',
      want: '考研英语真题，或任意小说', campus: '北校区', createdAt: t(3.1),
      art: { emoji: '📚', from: '#E4DCCB', to: '#C0B08A' }, likes: ['u5'], comments: [],
    }),
    item({
      id: 'i10', ownerId: 'u4', title: '滑板 31 寸（几乎全新）', category: '运动户外',
      condition: '全新', flaws: '只在操场试过两次', story: '入学前买的，结果一直没学会。希望它遇见一个平衡感好的人。',
      want: '一双 42 码球鞋，或任意运动装备', campus: '北校区', createdAt: t(3.6),
      art: { emoji: '🛹', from: '#F7E0CE', to: '#DFAF89' }, likes: ['u2'], comments: [],
    }),
    item({
      id: 'i11', ownerId: 'u6', title: '香薰蜡烛（雪松味，未点燃）', category: '生活用品',
      condition: '全新', story: '买了两支同款，另一支已经点完了。这一支想换给同样喜欢木头味道的人。',
      want: '一盆绿植，或一本设计杂志', campus: '西校区', createdAt: t(4.2),
      art: { emoji: '🕯️', from: '#EFE4D2', to: '#CDB99B' }, likes: ['u1'], comments: [],
    }),
    item({
      id: 'i12', ownerId: 'u3', title: '手账本 + 整套胶带', category: '兴趣好物',
      condition: '9成新', flaws: '本子写了前 12 页，可以撕掉',
      story: '去年开始记录每天一件小事，本子还剩一半。想把这件事传给下一个人。',
      want: '一本诗集，或拍立得相纸', campus: '东校区', createdAt: t(4.9),
      art: { emoji: '📔', from: '#F3DAD3', to: '#DCAEA1' }, likes: ['u6'], comments: [],
    }),
    item({
      id: 'i13', ownerId: 'u2', title: '骑行头盔 + 手套（M 码）', category: '运动户外',
      condition: '8成新', flaws: '头盔外壳有一道细划痕',
      story: '环湖骑行用过两次，后来换了公路车装备。安全第一，希望它继续被用上。',
      want: '咖啡豆，或任意户外小物', campus: '西校区', createdAt: t(5.4),
      art: { emoji: '🚴', from: '#D5E4EA', to: '#A6C1CC' }, likes: [], comments: [],
    }),
    item({
      id: 'i14', ownerId: 'u7', title: '黑胶唱片《海上钢琴师》OST', category: '兴趣好物',
      condition: '9成新', story: '宿舍没有唱机，一直当摆设。想给有唱机的人。',
      want: '任意黑胶，或一张海报', campus: '东校区', createdAt: t(6),
      art: { emoji: '💿', from: '#DDE0E7', to: '#AFB6C6' }, likes: ['u3'], comments: [],
    }),
    item({
      id: 'i15', ownerId: 'u4', title: '全新未拆封香水（代购多余三瓶）', category: '生活用品',
      condition: '全新', story: '朋友代购多了，成本价出，也可以换东西。',
      want: '等价物品即可', campus: '北校区', createdAt: t(0.8), review: 'pending',
      art: { emoji: '🧴', from: '#EFE0E6', to: '#C9AEB9' }, likes: [],
    }),
    item({
      id: 'i20', ownerId: 'u1', title: '旧版《瓦尔登湖》', category: '书籍教材',
      condition: '7成新', flaws: '书脊有折痕', story: '大一考试周每晚读两页的书，陪我熬过了最慌的那几天。',
      want: '一本诗集', campus: '东校区', createdAt: t(30), status: 'exchanged',
      art: { emoji: '📗', from: '#DDE6D5', to: '#B3C4A6' }, likes: ['u3'], comments: [],
    }),
    item({
      id: 'i21', ownerId: 'u3', title: '手账本 + 胶带（已交换）', category: '兴趣好物',
      condition: '9成新', story: '把记录小事这件事，交给了另一个人。',
      want: '一本散文集', campus: '东校区', createdAt: t(31), status: 'exchanged',
      art: { emoji: '📔', from: '#F3DAD3', to: '#D8A79A' }, likes: [], comments: [],
    }),
    item({
      id: 'i22', ownerId: 'u8', title: '雅思真题 18–19（有笔记）', category: '书籍教材',
      condition: '7成新', flaws: '做过两套听力', story: '考完就再也没翻开过，想留给还在准备的人。',
      want: '任意英语原版小说', campus: '北校区', createdAt: t(1.9),
      art: { emoji: '📕', from: '#EBDCDF', to: '#C9A9AF' }, likes: [], comments: [],
    }),

    // 心愿
    item({
      id: 'w1', kind: 'wish', ownerId: 'u1', title: '想换一盏不刺眼的护眼台灯', category: '生活用品',
      condition: '不限', story: '宿舍的灯晚上看书有点闪，想换一盏能陪我自习到闭馆的台灯。',
      want: '护眼台灯（USB 供电也可以）', campus: '东校区', createdAt: t(0.5),
      art: { emoji: '💡', from: '#F8E8C8', to: '#E6C287' }, likes: ['u2'], comments: [],
    }),
    item({
      id: 'w2', kind: 'wish', ownerId: 'u3', title: '想换一本有批注的《人间词话》', category: '书籍教材',
      condition: '有笔记更好', story: '喜欢看别人的批注，像在和一个陌生同学一起读书。',
      want: '《人间词话》任意版本', campus: '东校区', createdAt: t(1.6),
      art: { emoji: '📝', from: '#E7E0D2', to: '#C4B594' }, likes: ['u1'], comments: [],
    }),
    item({
      id: 'w3', kind: 'wish', ownerId: 'u4', title: '想换一套能两个人玩的桌游', category: '兴趣好物',
      condition: '配件齐全即可', story: '宿舍晚上断电前半小时，想和人一起玩点什么。',
      want: '双人桌游（卡牌 / 棋类都行）', campus: '北校区', createdAt: t(2.4),
      art: { emoji: '🎲', from: '#E9E2C9', to: '#C6B98F' }, likes: [], comments: [],
    }),
    item({
      id: 'w4', kind: 'wish', ownerId: 'u6', title: '想换一盆薄荷或迷迭香', category: '生活用品',
      condition: '活的就行', story: '想在窗台种点能吃的，泡水或者做菜都好。',
      want: '薄荷 / 迷迭香小盆栽', campus: '西校区', createdAt: t(3.3),
      art: { emoji: '🌿', from: '#DCEBD8', to: '#B0CDA6' }, likes: ['u3'], comments: [],
    }),
  ];

  const stories = [
    {
      id: 's1', userId: 'u3', exchangeId: 'e1', mood: '认识新朋友',
      title: '我用一本旧书，换到了一个会写信的人',
      content: '本来只是想处理掉一本读过的书。她在书里夹了一张卡片，写着「这本书陪我熬过了考试周，希望它也能陪你」。现在我们每周三一起去图书馆。',
      art: { emoji: '📮', from: '#F5E3D5', to: '#DDB69C' },
      likes: ['u1', 'u2', 'u4', 'u5', 'u6', 'u7'],
      comments: [{ id: 'cm6', userId: 'u1', text: '这张卡片我留着了，下次还你一张。', createdAt: t(6) }],
      createdAt: t(6.5), review: 'approved',
    },
    {
      id: 's2', userId: 'u2', exchangeId: null, mood: '物尽其用',
      title: '相机去了新家，夏天继续被记录',
      content: '一台在抽屉里躺了两年的胶片相机，换给了一个刚学摄影的学弟。他发来第一卷照片，操场和晚霞，和我当年拍的角度一模一样。',
      art: { emoji: '🌇', from: '#F8DFC9', to: '#DFAE8B' },
      likes: ['u1', 'u3', 'u7'],
      comments: [], createdAt: t(9.2), review: 'approved',
    },
    {
      id: 's3', userId: 'u4', exchangeId: null, mood: '开心',
      title: '一张桌游桌上，多了三个新朋友',
      content: '用一个闲置键盘换来一套桌游，结果我们四个人在宿舍楼道玩到熄灯。原来交换真的不只是换东西。',
      art: { emoji: '🎲', from: '#EAE3CA', to: '#C9BC92' },
      likes: ['u2', 'u3'], comments: [], createdAt: t(12.4), review: 'approved',
    },
  ];

  const conversations = [
    {
      id: 'c1', users: ['u1', 'u3'], itemId: 'i21', exchangeId: 'e1',
      messages: [
        { id: 'm1', senderId: 'u1', type: 'text', text: '书我看完了，扉页那张卡片我留着啦。', createdAt: t(8.2) },
        { id: 'm2', senderId: 'u3', type: 'text', text: '那就好，我写的时候还在想会不会太矫情。', createdAt: t(8.1) },
        { id: 'm3', senderId: 'u1', type: 'text', text: '完全不会。下次换书还找你。', createdAt: t(8.0) },
      ],
      readBy: { u1: t(8), u3: t(8) }, mutedBy: [], createdAt: t(9), updatedAt: t(8),
    },
    {
      id: 'c2', users: ['u1', 'u2'], itemId: 'i4', exchangeId: 'e2',
      messages: [
        { id: 'm4', senderId: 'u1', type: 'text', text: '你好，这把壶还在吗？我想用一条羊毛围巾换。', createdAt: t(1.3) },
        { id: 'm5', senderId: 'u2', type: 'text', text: '在的，围巾正好适合冬天。壶嘴有个很小的磕碰，我先说清楚。', createdAt: t(1.28) },
        { id: 'm6', senderId: 'u1', type: 'offer', text: '发来一张报价卡', payload: { itemId: 'i7', note: '围巾洗过，没有起球' }, createdAt: t(1.25) },
        { id: 'm7', senderId: 'u2', type: 'text', text: '可以，你定个时间？我周三下午有空。', createdAt: t(1.2) },
        { id: 'm8', senderId: 'u2', type: 'meet', text: '约定周三 14:30 · 东区图书馆门口', payload: { time: '周三 14:30', place: '东区图书馆门口' }, createdAt: t(1.1) },
      ],
      readBy: { u1: t(1.1), u2: t(1.1) }, mutedBy: [], createdAt: t(1.35), updatedAt: t(1.1),
    },
    {
      id: 'c3', users: ['u1', 'u4'], itemId: 'i3', exchangeId: null,
      messages: [
        { id: 'm9', senderId: 'u4', type: 'text', text: '同学你好，键盘还在的，你那边有什么可以换？', createdAt: t(0.15) },
      ],
      readBy: { u4: t(0.15) }, mutedBy: [], createdAt: t(0.2), updatedAt: t(0.15),
    },
  ];

  const exchanges = [
    {
      id: 'e1', conversationId: 'c1', requesterId: 'u1', responderId: 'u3',
      itemId: 'i21', offerItemId: 'i20',
      snapshot: {
        responder: { title: '手账本 + 胶带（已交换）', art: { emoji: '📔', from: '#F3DAD3', to: '#D8A79A' }, condition: '9成新', flaws: '前 12 页写过，可撕', ownerId: 'u3' },
        requester: { title: '旧版《瓦尔登湖》', art: { emoji: '📗', from: '#DDE6D5', to: '#B3C4A6' }, condition: '7成新', flaws: '书脊有折痕', ownerId: 'u1' },
      },
      meetTime: '11月18日 16:00', meetPlace: '东区图书馆一楼大厅',
      status: 'completed', agreedBy: ['u3'], confirmedBy: ['u1', 'u3'], completedBy: ['u1', 'u3'],
      timeline: [
        { at: t(10), text: '林小满 发起交换', actorId: 'u1' },
        { at: t(9.8), text: '苏念 同意了这次交换', actorId: 'u3' },
        { at: t(9.5), text: '双方确认时间与地点：东区图书馆一楼大厅', actorId: 'u1' },
        { at: t(9.1), text: '线下见面，完成验货', actorId: 'u3' },
        { at: t(9), text: '交换完成，双方都留下了感谢', actorId: 'u1' },
      ],
      feedbacks: {
        u1: { moods: ['惊喜', '认识新朋友'], ratings: ['描述真实', '准时', '友好'], card: '扉页那张卡片我留着，下次还你一张。', public: true, at: t(8.9) },
        u3: { moods: ['治愈', '物尽其用'], ratings: ['描述真实', '友好'], card: '谢谢你认真读完它，也谢谢你愿意讲你的故事。', public: true, at: t(8.8) },
      },
      publicStoryId: 's1', createdAt: t(10), completedAt: t(3), nextAuto: null, abnormalReason: null,
    },
    {
      id: 'e2', conversationId: 'c2', requesterId: 'u1', responderId: 'u2',
      itemId: 'i4', offerItemId: 'i7',
      snapshot: {
        responder: { title: '木柄手冲咖啡壶 600ml', art: { emoji: '☕', from: '#E3D3C3', to: '#C6A88D' }, condition: '8成新', flaws: '壶嘴有极小磕碰', ownerId: 'u2' },
        requester: { title: '冬日羊毛围巾（米白）', art: { emoji: '🧣', from: '#F0E4D8', to: '#D6C0A8' }, condition: '9成新', flaws: '无', ownerId: 'u1' },
      },
      meetTime: '周三 14:30', meetPlace: '东区图书馆门口',
      status: 'agreed', agreedBy: ['u2'], confirmedBy: ['u1'], completedBy: [],
      timeline: [
        { at: t(1.25), text: '林小满 发起交换', actorId: 'u1' },
        { at: t(1.2), text: '陈屿 同意了这次交换', actorId: 'u2' },
        { at: t(1.1), text: '陈屿 提议：周三 14:30 · 东区图书馆门口', actorId: 'u2' },
        { at: t(1.05), text: '林小满 已确认时间地点，等待对方确认', actorId: 'u1' },
      ],
      feedbacks: {}, publicStoryId: null, createdAt: t(1.25), nextAuto: null, abnormalReason: null,
    },
    {
      id: 'e3', conversationId: null, requesterId: 'u6', responderId: 'u7',
      itemId: 'i14', offerItemId: 'i11',
      snapshot: {
        responder: { title: '黑胶唱片《海上钢琴师》OST', art: { emoji: '💿', from: '#DDE0E7', to: '#AFB6C6' }, condition: '9成新', flaws: '无', ownerId: 'u7' },
        requester: { title: '香薰蜡烛（雪松味）', art: { emoji: '🕯️', from: '#EFE4D2', to: '#CDB99B' }, condition: '全新', flaws: '无', ownerId: 'u6' },
      },
      meetTime: '12月20日 18:00', meetPlace: '西区食堂二层门口',
      status: 'abnormal', agreedBy: ['u7'], confirmedBy: ['u6', 'u7'], completedBy: [],
      timeline: [
        { at: t(6), text: '顾笙 发起交换', actorId: 'u6' },
        { at: t(5.9), text: '白露 同意了这次交换', actorId: 'u7' },
        { at: t(5.8), text: '双方确认时间与地点', actorId: 'u6' },
        { at: t(3), text: '顾笙 反馈：约定时间对方未到场', actorId: 'u6' },
      ],
      feedbacks: {}, publicStoryId: null, createdAt: t(6), nextAuto: null,
      abnormalReason: '约定时间对方未到场，等待平台介入',
    },
  ];

  const notifications = [
    { id: 'n1', userId: 'u1', type: 'like', text: '苏念 赞了你的「冬日羊毛围巾」', link: { page: 'item', id: 'i7' }, createdAt: t(0.2), read: false },
    { id: 'n2', userId: 'u1', type: 'wishMatch', text: '有同学发布心愿「想换一盏不刺眼的护眼台灯」，和你发布的物品可能匹配', link: { page: 'item', id: 'w1' }, createdAt: t(0.45), read: false },
    { id: 'n3', userId: 'u1', type: 'exchange', text: '陈屿 已同意交换，去确认时间地点吧', link: { page: 'exchange', id: 'e2' }, createdAt: t(1.2), read: false },
    { id: 'n4', userId: 'u1', type: 'comment', text: '周野 评论了你的「冬日羊毛围巾」：好看，适合冬天', link: { page: 'item', id: 'i7' }, createdAt: t(1.6), read: true },
    { id: 'n5', userId: 'u1', type: 'thanks', text: '苏念 给你留下了一张感谢卡', link: { page: 'thanks', id: 'e1' }, createdAt: t(8.8), read: true },
    { id: 'n6', userId: 'u5', type: 'system', text: '欢迎来到 MyCampusCircle，完成学生认证后就可以发布闲置啦', createdAt: t(5.9), read: false },
    { id: 'n7', userId: 'u2', type: 'exchange', text: '林小满 想用围巾换你的手冲壶', link: { page: 'exchange', id: 'e2' }, createdAt: t(1.25), read: true },
  ];

  const reports = [
    {
      id: 'r1', reporterId: 'u4', targetType: 'user', targetId: 'u5', targetLabel: '何知',
      reason: '骚扰', detail: '聊天中反复索要私人联系方式，已明确拒绝后仍在继续。',
      status: 'open', createdAt: t(0.9), exchangeId: null,
    },
    {
      id: 'r2', reporterId: 'u2', targetType: 'item', targetId: 'i10', targetLabel: '滑板 31 寸（几乎全新）',
      reason: '描述不符', detail: '线下看到板面有明显划痕，与「几乎全新」不一致。',
      status: 'open', createdAt: t(2.1), exchangeId: null,
    },
    {
      id: 'r3', reporterId: 'u3', targetType: 'item', targetId: 'i15', targetLabel: '全新未拆封香水（代购多余三瓶）',
      reason: '疑似商业化', detail: '看起来像批量代购转卖，不太符合易物氛围。',
      status: 'resolved', createdAt: t(3.4), resolution: '已下架处理', resolvedAt: t(3.1), exchangeId: null,
    },
  ];

  const themes = [
    { id: 'th1', name: '一本未知的惊喜书', emoji: '📦', desc: '各出一本你读过的书，附一张写给陌生人的卡片', color: '#D9E6D6', joins: 46, deadline: '12月28日', rule: '书籍教材类，7 成新以上，扉页可写祝福' },
    { id: 'th2', name: '冬日宿舍好物', emoji: '🧤', desc: '暖手宝、保温杯、小夜灯，让冬天好过一点', color: '#F6E2CD', joins: 38, deadline: '12月30日', rule: '生活用品类，功能完好，可正常使用' },
    { id: 'th3', name: '一件能带来好心情的小物', emoji: '🌈', desc: '不贵重，但看到会笑一下的东西', color: '#EDE0EC', joins: 27, deadline: '1月5日', rule: '任意类别，价值不限，需附一句祝福' },
    { id: 'th4', name: '一件有校园故事的闲置', emoji: '🏫', desc: '陪过你一段校园时光的物品，连同故事一起交换', color: '#DFE5EC', joins: 19, deadline: '1月8日', rule: '需在物品故事里写明它的校园来历' },
  ];

  return {
    version: 1,
    users, items, stories, conversations, exchanges, notifications, reports, themes,
    follows: [{ followerId: 'u1', followeeId: 'u2' }],
    sessions: [], adminTokens: [], scheduled: [], auditLogs: [], idempotency: [],
    seededAt: new Date(now).toISOString(),
  };
}

module.exports = { seed };
