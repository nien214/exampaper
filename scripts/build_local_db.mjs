import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const DB_PATH = resolve(ROOT, "data", "exampaper.db");
const SOURCE_MANIFEST_PATH = resolve(ROOT, "data", "classical_source_manifest.json");
const IMPORTED_PASSAGES_PATH = resolve(ROOT, "data", "imported_exam_passages.json");

const modernEntries = [
  { title: "目送", author: "龙应台", source: "《目送》", genre: "记叙文" },
  { title: "孩子你慢慢来", author: "龙应台", source: "《孩子你慢慢来》", genre: "记叙文" },
  { title: "人生三书", author: "龙应台", source: "《龙应台散文》", genre: "论说文" },
  { title: "提醒幸福", author: "毕淑敏", source: "《毕淑敏散文》", genre: "论说文" },
  { title: "爱怕什么", author: "毕淑敏", source: "《毕淑敏散文》", genre: "论说文" },
  { title: "我很重要", author: "毕淑敏", source: "《毕淑敏散文》", genre: "论说文" },
  { title: "心田上的百合花", author: "林清玄", source: "《林清玄散文》", genre: "记叙文" },
  { title: "温一壶月光下酒", author: "林清玄", source: "《林清玄散文》", genre: "记叙文" },
  { title: "人生最美是清欢", author: "林清玄", source: "《林清玄散文》", genre: "论说文" },
  { title: "时间从来不语", author: "林清玄", source: "《林清玄散文》", genre: "论说文" },
  { title: "我在", author: "张晓风", source: "《张晓风散文》", genre: "记叙文" },
  { title: "行道树", author: "张晓风", source: "《张晓风散文》", genre: "论说文" },
  { title: "山居笔记", author: "余秋雨", source: "《山居笔记》", genre: "记叙文" },
  { title: "文化苦旅", author: "余秋雨", source: "《文化苦旅》", genre: "记叙文" },
  { title: "道士塔", author: "余秋雨", source: "《文化苦旅》", genre: "记叙文" },
  { title: "都江堰", author: "余秋雨", source: "《文化苦旅》", genre: "说明文" },
  { title: "一只特立独行的猪", author: "王小波", source: "《王小波随笔》", genre: "记叙文" },
  { title: "我的精神家园", author: "王小波", source: "《王小波随笔》", genre: "论说文" },
  { title: "人生的境界", author: "冯友兰", source: "《中国哲学简史》", genre: "论说文" },
  { title: "谈美", author: "朱光潜", source: "《谈美》", genre: "论说文" },
  { title: "谈文学", author: "朱光潜", source: "《谈文学》", genre: "论说文" },
  { title: "读书苦乐", author: "周国平", source: "《周国平散文》", genre: "论说文" },
  { title: "人生哲思", author: "周国平", source: "《周国平散文》", genre: "论说文" },
  { title: "守望的距离", author: "周国平", source: "《周国平散文》", genre: "论说文" },
  { title: "生活在大自然的怀抱", author: "刘亮程", source: "《一个人的村庄》", genre: "记叙文" },
  { title: "寒风吹彻", author: "刘亮程", source: "《一个人的村庄》", genre: "记叙文" },
  { title: "一个人的村庄", author: "刘亮程", source: "《一个人的村庄》", genre: "记叙文" },
  { title: "父亲的背影", author: "贾平凹", source: "《贾平凹散文》", genre: "记叙文" },
  { title: "秦腔", author: "贾平凹", source: "《贾平凹散文》", genre: "说明文" },
  { title: "丑石", author: "贾平凹", source: "《贾平凹散文》", genre: "记叙文" },
  { title: "年轮", author: "铁凝", source: "《铁凝散文》", genre: "记叙文" },
  { title: "麦田里的守望", author: "迟子建", source: "《迟子建散文》", genre: "记叙文" },
  { title: "北极村童话", author: "迟子建", source: "《迟子建散文》", genre: "记叙文" },
  { title: "母亲的河", author: "阿来", source: "《阿来散文》", genre: "记叙文" },
  { title: "草原散记", author: "阿来", source: "《阿来散文》", genre: "记叙文" },
  { title: "山里的孩子", author: "曹文轩", source: "《曹文轩散文》", genre: "记叙文" },
  { title: "草房子", author: "曹文轩", source: "《草房子》", genre: "记叙文" },
  { title: "青铜葵花", author: "曹文轩", source: "《青铜葵花》", genre: "记叙文" },
  { title: "我的阿勒泰", author: "李娟", source: "《我的阿勒泰》", genre: "记叙文" },
  { title: "冬牧场", author: "李娟", source: "《冬牧场》", genre: "记叙文" },
  { title: "遥远的向日葵地", author: "李娟", source: "《散文集》", genre: "记叙文" },
  { title: "我们仨", author: "杨绛", source: "《我们仨》", genre: "记叙文" },
  { title: "干校六记", author: "杨绛", source: "《干校六记》", genre: "记叙文" },
  { title: "将饮茶", author: "杨绛", source: "《散文集》", genre: "记叙文" },
  { title: "围城随笔", author: "钱钟书", source: "《围城》", genre: "论说文" },
  { title: "写在人生边上", author: "钱钟书", source: "《随笔集》", genre: "论说文" },
  { title: "小城三月", author: "萧红", source: "《呼兰河传》", genre: "记叙文" },
  { title: "呼兰河传", author: "萧红", source: "《呼兰河传》", genre: "记叙文" },
  { title: "城南旧事", author: "林海音", source: "《城南旧事》", genre: "记叙文" },
  { title: "冬阳童年骆驼队", author: "林海音", source: "《城南旧事》", genre: "记叙文" }
];

const classicalEntries = [
  {
    title: "陋室铭",
    author: "刘禹锡",
    source: "《全唐文》",
    genre: "古文",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E9%99%8B%E5%AE%A4%E9%8A%98",
    fulltext: `山不在高，有仙则名。水不在深，有龙则灵。斯是陋室，惟吾德馨。苔痕上阶绿，草色入帘青。谈笑有鸿儒，往来无白丁。可以调素琴，阅金经。无丝竹之乱耳，无案牍之劳形。南阳诸葛庐，西蜀子云亭。孔子云：何陋之有？`
  },
  {
    title: "爱莲说",
    author: "周敦颐",
    source: "《周元公集》",
    genre: "古文",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E6%84%9B%E8%93%AE%E8%AA%AA",
    fulltext: `水陆草木之花，可爱者甚蕃。晋陶渊明独爱菊。自李唐来，世人盛爱牡丹。予独爱莲之出淤泥而不染，濯清涟而不妖，中通外直，不蔓不枝，香远益清，亭亭净植，可远观而不可亵玩焉。

予谓菊，花之隐逸者也；牡丹，花之富贵者也；莲，花之君子者也。噫！菊之爱，陶后鲜有闻。莲之爱，同予者何人？牡丹之爱，宜乎众矣。`
  },
  {
    title: "记承天寺夜游",
    author: "苏轼",
    source: "《东坡志林》",
    genre: "古文",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E8%A8%98%E6%89%BF%E5%A4%A9%E5%AF%BA%E5%A4%9C%E9%81%8A",
    fulltext: `元丰六年十月十二日夜，解衣欲睡，月色入户，欣然起行。念无与乐者，遂至承天寺寻张怀民。怀民亦未寝，相与步于中庭。

庭下如积水空明，水中藻荇交横，盖竹柏影也。何夜无月？何处无竹柏？但少闲人如吾两人耳。`
  },
  {
    title: "马说",
    author: "韩愈",
    source: "《韩昌黎文集》",
    genre: "古文",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E9%9B%9C%E8%AA%AA%E5%9B%9B",
    fulltext: `世有伯乐，然后有千里马。千里马常有，而伯乐不常有。故虽有名马，只辱于奴隶人之手，骈死于槽枥之间，不以千里称也。马之千里者，一食或尽粟一石。食马者，不知其能千里而食也。是马也，虽有千里之能，食不饱，力不足，才美不外见，且欲与常马等不可得，安求其能千里也？策之不以其道，食之不能尽其材，鸣之而不能通其意，执策而临之，曰：“天下无马！”呜呼！其真无马邪？其真不知马也。`
  },
  {
    title: "卖油翁",
    author: "欧阳修",
    source: "《归田录》",
    genre: "古文",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E8%B3%A3%E6%B2%B9%E7%BF%81",
    fulltext: `陈康肃公尧咨善射，当世无双，公亦以此自矜。尝射于家圃，有卖油翁释担而立，睨之，久而不去。见其发矢十中八九，但微颔之。

康肃问曰：“汝亦知射乎？吾射不亦精乎？”翁曰：“无他，但手熟尔。”康肃忿然曰：“尔安敢轻吾射！”翁曰：“以我酌油知之。”乃取一葫芦置于地，以钱覆其口，徐以杓酌油沥之，自钱孔入而钱不湿。因曰：“我亦无他，惟手熟尔。”康肃笑而遣之。`
  },
  {
    title: "伤仲永",
    author: "王安石",
    source: "《临川先生文集》",
    genre: "古文",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E5%82%B7%E4%BB%B2%E6%B0%B8",
    fulltext: `金溪民方仲永，世隶耕。仲永生五年，未尝识书具，忽啼求之。父异焉，借旁近与之，即书诗四句，并自为其名。其诗以养父母、收族为意，传一乡秀才观之。自是指物作诗立就，其文理皆有可观者。邑人奇之，稍稍宾客其父，或以钱币乞之。父利其然也，日扳仲永环谒于邑人，不使学。

予闻之也久。明道中，从先人还家，于舅家见之，十二三矣。令作诗，不能称前时之闻。又七年，还自扬州，复到舅家，问焉，曰：“泯然众人矣。”

王子曰：仲永之通悟，受之天也。其受之天也，贤于材人远矣。卒之为众人，则其受于人者不至也。彼其受之天也，如此其贤也，不受之人，且为众人；今夫不受之天，固众人，又不受之人，得为众人而已邪？`
  },
  {
    title: "桃花源记",
    author: "陶渊明",
    source: "《陶渊明集》",
    genre: "古文",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E6%A1%83%E8%8A%B1%E6%BA%90%E8%A8%98",
    fulltext: `晋太元中，武陵人捕鱼为业。缘溪行，忘路之远近。忽逢桃花林，夹岸数百步，中无杂树，芳草鲜美，落英缤纷。渔人甚异之。复前行，欲穷其林。

林尽水源，便得一山，山有小口，仿佛若有光。便舍船，从口入。初极狭，才通人。复行数十步，豁然开朗。土地平旷，屋舍俨然，有良田、美池、桑竹之属。阡陌交通，鸡犬相闻。其中往来种作，男女衣着，悉如外人。黄发垂髫，并怡然自乐。

见渔人，乃大惊，问所从来。具答之。便要还家，设酒杀鸡作食。村中闻有此人，咸来问讯。自云先世避秦时乱，率妻子邑人来此绝境，不复出焉，遂与外人间隔。问今是何世，乃不知有汉，无论魏晋。此人一一为具言所闻，皆叹惋。余人各复延至其家，皆出酒食。停数日，辞去。此中人语云：“不足为外人道也。”

既出，得其船，便扶向路，处处志之。及郡下，诣太守，说如此。太守即遣人随其往，寻向所志，遂迷，不复得路。

南阳刘子骥，高尚士也。闻之，欣然规往。未果，寻病终。后遂无问津者。`
  },
  {
    title: "小石潭记",
    author: "柳宗元",
    source: "《柳河东集》",
    genre: "古文",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E8%87%B3%E5%B0%8F%E4%B8%98%E8%A5%BF%E5%B0%8F%E7%9F%B3%E6%BD%AD%E8%A8%98",
    fulltext: `从小丘西行百二十步，隔篁竹，闻水声，如鸣珮环，心乐之。伐竹取道，下见小潭，水尤清洌。全石以为底，近岸，卷石底以出，为坻，为屿，为嵁，为岩。青树翠蔓，蒙络摇缀，参差披拂。

潭中鱼可百许头，皆若空游无所依。日光下澈，影布石上，佁然不动；俶尔远逝，往来翕忽，似与游者相乐。

潭西南而望，斗折蛇行，明灭可见。其岸势犬牙差互，不可知其源。

坐潭上，四面竹树环合，寂寥无人，凄神寒骨，悄怆幽邃。以其境过清，不可久居，乃记之而去。

同游者：吴武陵，龚古，余弟宗玄。隶而从者，崔氏二小生：曰恕己，曰奉壹。`
  },
  {
    title: "岳阳楼记",
    author: "范仲淹",
    source: "《范文正公集》",
    genre: "古文",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E5%B2%B3%E9%99%BD%E6%A8%93%E8%A8%98",
    fulltext: `庆历四年春，滕子京谪守巴陵郡。越明年，政通人和，百废具兴，乃重修岳阳楼，增其旧制，刻唐贤今人诗赋于其上；属予作文以记之。

予观夫巴陵胜状，在洞庭一湖。衔远山，吞长江，浩浩汤汤，横无际涯；朝晖夕阴，气象万千；此则岳阳楼之大观也，前人之述备矣。然则北通巫峡，南极潇湘，迁客骚人，多会于此，览物之情，得无异乎？

若夫淫雨霏霏，连月不开，阴风怒号，浊浪排空；日星隐曜，山岳潜形；商旅不行，樯倾楫摧；薄暮冥冥，虎啸猿啼。登斯楼也，则有去国怀乡，忧谗畏讥，满目萧然，感极而悲者矣。

至若春和景明，波澜不惊，上下天光，一碧万顷；沙鸥翔集，锦鳞游泳；岸芷汀兰，郁郁青青。而或长烟一空，皓月千里，浮光跃金，静影沉璧；渔歌互答，此乐何极。登斯楼也，则有心旷神怡，宠辱偕忘，把酒临风，其喜洋洋者矣。

嗟夫！予尝求古仁人之心，或异二者之为，何哉？不以物喜，不以己悲；居庙堂之高，则忧其民；处江湖之远，则忧其君。是进亦忧，退亦忧。然则何时而乐耶？其必曰：“先天下之忧而忧，后天下之乐而乐”乎。噫！微斯人，吾谁与归？

时六年九月十五日。`
  },
  {
    title: "醉翁亭记",
    author: "欧阳修",
    source: "《欧阳文忠公集》",
    genre: "古文",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E9%86%89%E7%BF%81%E4%BA%AD%E8%A8%98",
    fulltext: `环滁皆山也。其西南诸峰，林壑尤美。望之蔚然而深秀者，琅琊也。山行六七里，渐闻水声潺潺，而泻出于两峰之间者，酿泉也。峰回路转，有亭翼然临于泉上者，醉翁亭也。作亭者谁？山之僧曰智仙也。名之者谁？太守自谓也。太守与客来饮于此，饮少辄醉，而年又最高，故自号曰醉翁也。醉翁之意不在酒，在乎山水之间也。山水之乐，得之心而寓之酒也。

若夫日出而林霏开，云归而岩穴暝，晦明变化者，山间之朝暮也。野芳发而幽香，佳木秀而繁阴，风霜高洁，水落而石出者，山间之四时也。朝而往，暮而归，四时之景不同，而乐亦无穷也。

至于负者歌于途，行者休于树，前者呼，后者应，伛偻提携，往来而不绝者，滁人游也。临溪而渔，溪深而鱼肥；酿泉为酒，泉香而酒洌；山肴野蔌，杂然而前陈者，太守宴也。宴酣之乐，非丝非竹，射者中，弈者胜，觥筹交错，起坐而喧哗者，众宾欢也；苍颜白发，颓然乎其间者，太守醉也。

已而夕阳在山，人影散乱，太守归而宾客从也。树林阴翳，鸣声上下，游人去而禽鸟乐也。然而禽鸟知山林之乐，而不知人之乐；人知从太守游而乐，而不知太守之乐其乐也。醉能同其乐，醒能述以文者，太守也。太守谓谁？庐陵欧阳修也。`
  },
  {
    title: "湖心亭看雪",
    author: "张岱",
    source: "《陶庵梦忆》",
    genre: "古文",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E6%B9%96%E5%BF%83%E4%BA%AD%E7%9C%8B%E9%9B%AA",
    fulltext: `崇祯五年十二月，余住西湖。大雪三日，湖中人鸟声俱绝。

是日，更定矣，余拏一小舟，拥毳衣炉火，独往湖心亭看雪。雾凇沆砀，天与云、与山、与水，上下一白。湖上影子，惟长堤一痕，湖心亭一点，与余舟一芥，舟中人两三粒而已。

到亭上，有两人铺毡对坐，一童子烧酒，炉正沸。见余，大喜曰：“湖中焉得更有此人！”拉余同饮。余强饮三大白而别。问其姓氏，是金陵人，客此。

及下船，舟子喃喃曰：“莫说相公痴，更有痴似相公者！”`
  },
  {
    title: "口技",
    author: "林嗣环",
    source: "《虞初新志》",
    genre: "古文",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E5%8F%A3%E6%8A%80",
    fulltext: `京中有善口技者。会宾客大宴，于厅事之东北角，施八尺屏障，口技人坐屏障中，一桌、一椅、一扇、一抚尺而已。众宾团坐。少顷，但闻屏障中抚尺一下，满坐寂然，无敢哗者。

遥闻深巷中犬吠，便有妇人惊觉欠伸，其夫呓语。既而儿醒，大啼。夫令妇抚儿乳，儿含乳啼，妇拍而呜之。又一大儿醒，絮絮不止。当是时，妇手拍儿声，口中呜声，儿含乳啼声，大儿初醒声，夫叱大儿声，一时齐发，众妙毕备。满坐宾客无不伸颈，侧目，微笑，默叹，以为妙绝。

未几，夫齁声起，妇拍儿亦渐拍渐止。微闻有鼠作作索索，盆器倾侧，妇梦中咳嗽。宾客意少舒，稍稍正坐。

忽一人大呼“火起”，夫起大呼，妇亦起大呼。两儿齐哭。俄而百千人大呼，百千儿哭，百千犬吠。中间力拉崩倒之声，火爆声，呼呼风声，百千齐作；又夹百千求救声，曳屋许许声，抢夺声，泼水声。凡所应有，无所不有。虽人有百手，手有百指，不能指其一端；人有百口，口有百舌，不能名其一处也。于是宾客无不变色离席，奋袖出臂，两股战战，几欲先走。

忽然抚尺一下，群响毕绝。撤屏视之，一人、一桌、一椅、一扇、一抚尺而已。`
  },
  {
    title: "静夜思",
    author: "李白",
    source: "《唐诗三百首》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E9%9D%9C%E5%A4%9C%E6%80%9D",
    fulltext: `床前明月光，
疑是地上霜。
举头望明月，
低头思故乡。`
  },
  {
    title: "春晓",
    author: "孟浩然",
    source: "《唐诗三百首》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E6%98%A5%E6%9B%89_(%E5%AD%9F%E6%B5%A9%E7%84%B6)",
    fulltext: `春眠不觉晓，
处处闻啼鸟。
夜来风雨声，
花落知多少。`
  },
  {
    title: "登鹳雀楼",
    author: "王之涣",
    source: "《全唐诗》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E7%99%BB%E9%B8%9B%E9%9B%80%E6%A8%93_(%E7%8E%8B%E4%B9%8B%E6%B8%99)",
    fulltext: `白日依山尽，
黄河入海流。
欲穷千里目，
更上一层楼。`
  },
  {
    title: "黄鹤楼",
    author: "崔颢",
    source: "《全唐诗》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E9%BB%83%E9%B6%B4%E6%A8%93_(%E5%B4%94%E9%A1%A5)",
    fulltext: `昔人已乘黄鹤去，
此地空余黄鹤楼。
黄鹤一去不复返，
白云千载空悠悠。
晴川历历汉阳树，
芳草萋萋鹦鹉洲。
日暮乡关何处是？
烟波江上使人愁。`
  },
  {
    title: "山居秋暝",
    author: "王维",
    source: "《唐诗三百首》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E5%B1%B1%E5%B1%85%E7%A7%8B%E6%9A%9D",
    fulltext: `空山新雨后，
天气晚来秋。
明月松间照，
清泉石上流。
竹喧归浣女，
莲动下渔舟。
随意春芳歇，
王孙自可留。`
  },
  {
    title: "使至塞上",
    author: "王维",
    source: "《全唐诗》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E4%BD%BF%E8%87%B3%E5%A1%9E%E4%B8%8A",
    fulltext: `单车欲问边，
属国过居延。
征蓬出汉塞，
归雁入胡天。
大漠孤烟直，
长河落日圆。
萧关逢候骑，
都护在燕然。`
  },
  {
    title: "饮酒·其五",
    author: "陶渊明",
    source: "《陶渊明集》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E9%A3%B2%E9%85%92%E4%BA%8C%E5%8D%81%E9%A6%96",
    fulltext: `结庐在人境，
而无车马喧。
问君何能尔？
心远地自偏。
采菊东篱下，
悠然见南山。
山气日夕佳，
飞鸟相与还。
此中有真意，
欲辨已忘言。`
  },
  {
    title: "次北固山下",
    author: "王湾",
    source: "《全唐诗》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E6%AC%A1%E5%8C%97%E5%9B%BA%E5%B1%B1%E4%B8%8B",
    fulltext: `客路青山外，
行舟绿水前。
潮平两岸阔，
风正一帆悬。
海日生残夜，
江春入旧年。
乡书何处达？
归雁洛阳边。`
  },
  {
    title: "泊秦淮",
    author: "杜牧",
    source: "《全唐诗》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E6%B3%8A%E7%A7%A6%E6%B7%AE",
    fulltext: `烟笼寒水月笼沙，
夜泊秦淮近酒家。
商女不知亡国恨，
隔江犹唱后庭花。`
  },
  {
    title: "赤壁",
    author: "杜牧",
    source: "《全唐诗》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E8%B5%A4%E5%A3%81",
    fulltext: `折戟沉沙铁未销，
自将磨洗认前朝。
东风不与周郎便，
铜雀春深锁二乔。`
  },
  {
    title: "无题·相见时难别亦难",
    author: "李商隐",
    source: "《李义山诗集》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E7%84%A1%E9%A1%8C_(%E7%9B%B8%E8%A6%8B%E6%99%82%E9%9B%A3%E5%88%A5%E4%BA%A6%E9%9B%A3)",
    fulltext: `相见时难别亦难，
东风无力百花残。
春蚕到死丝方尽，
蜡炬成灰泪始干。
晓镜但愁云鬓改，
夜吟应觉月光寒。
蓬山此去无多路，
青鸟殷勤为探看。`
  },
  {
    title: "夜雨寄北",
    author: "李商隐",
    source: "《李义山诗集》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E5%A4%9C%E9%9B%A8%E5%AF%84%E5%8C%97",
    fulltext: `君问归期未有期，
巴山夜雨涨秋池。
何当共剪西窗烛，
却话巴山夜雨时。`
  },
  {
    title: "江雪",
    author: "柳宗元",
    source: "《柳河东集》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E6%B1%9F%E9%9B%AA",
    fulltext: `千山鸟飞绝，
万径人踪灭。
孤舟蓑笠翁，
独钓寒江雪。`
  },
  {
    title: "望岳",
    author: "杜甫",
    source: "《杜工部集》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E6%9C%9B%E5%B6%BD_(%E5%B2%B1%E5%AE%97%E5%A4%AB%E5%A6%82%E4%BD%95)",
    fulltext: `岱宗夫如何，
齐鲁青未了。
造化钟神秀，
阴阳割昏晓。
荡胸生曾云，
决眦入归鸟。
会当凌绝顶，
一览众山小。`
  },
  {
    title: "春望",
    author: "杜甫",
    source: "《杜工部集》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E6%98%A5%E6%9C%9B",
    fulltext: `国破山河在，
城春草木深。
感时花溅泪，
恨别鸟惊心。
烽火连三月，
家书抵万金。
白头搔更短，
浑欲不胜簪。`
  },
  {
    title: "水调歌头·明月几时有",
    author: "苏轼",
    source: "《东坡乐府》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E6%B0%B4%E8%AA%BF%E6%AD%8C%E9%A0%AD_(%E6%98%8E%E6%9C%88%E5%B9%BE%E6%99%82%E6%9C%89)",
    fulltext: `明月几时有？把酒问青天。
不知天上宫阙，今夕是何年。
我欲乘风归去，又恐琼楼玉宇，高处不胜寒。
起舞弄清影，何似在人间！

转朱阁，低绮户，照无眠。
不应有恨，何事长向别时圆？
人有悲欢离合，月有阴晴圆缺，此事古难全。
但愿人长久，千里共婵娟。`
  },
  {
    title: "游子吟",
    author: "孟郊",
    source: "《孟东野诗集》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E9%81%8A%E5%AD%90%E5%90%9F_(%E5%AD%9F%E9%83%8A)",
    fulltext: `慈母手中线，
游子身上衣。
临行密密缝，
意恐迟迟归。
谁言寸草心，
报得三春晖。`
  },
  {
    title: "天净沙·秋思",
    author: "马致远",
    source: "《全元散曲》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E5%AE%8B%E5%85%83%E6%88%B2%E6%9B%B2%E5%8F%B2/%E7%AC%AC%E5%8D%81%E4%BA%8C%E7%AB%A0",
    fulltext: `枯藤老树昏鸦，
小桥流水人家，
古道西风瘦马。
夕阳西下，
断肠人在天涯。`
  },
  {
    title: "送杜少府之任蜀州",
    author: "王勃",
    source: "《王子安集》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E6%9D%9C%E5%B0%91%E5%BA%9C%E4%B9%8B%E4%BB%BB%E8%9C%80%E5%B7%9E",
    fulltext: `城阙辅三秦，
风烟望五津。
与君离别意，
同是宦游人。
海内存知己，
天涯若比邻。
无为在歧路，
儿女共沾巾。`
  },
  {
    title: "早发白帝城",
    author: "李白",
    source: "《李太白全集》",
    genre: "诗歌",
    sourceUrl: "https://zh.wikisource.org/zh-hans/%E6%97%A9%E7%99%BC%E7%99%BD%E5%B8%9D%E5%9F%8E",
    fulltext: `朝辞白帝彩云间，
千里江陵一日还。
两岸猿声啼不尽，
轻舟已过万重山。`
  }
];

function toSqlLiteral(value) {
  if (value === null || value === undefined) {
    return "NULL";
  }

  return `'${String(value).replaceAll("'", "''")}'`;
}

const rows = [
  ...modernEntries.map((entry) => ({ ...entry, fulltext: null })),
  ...classicalEntries,
  ...(existsSync(IMPORTED_PASSAGES_PATH)
    ? JSON.parse(readFileSync(IMPORTED_PASSAGES_PATH, "utf8"))
    : [])
]
  .filter((entry) => typeof entry.fulltext === "string" && entry.fulltext.trim())
  .map((entry, index) => ({
    id: index + 1,
    title: entry.title,
    author: entry.author,
    source: entry.source,
    fulltext: entry.fulltext.trim(),
    genre: entry.genre
  }));

const schemaSql = readFileSync(resolve(ROOT, "db", "schema.sql"), "utf8");
const insertSql = rows
  .map(
    (row) =>
      `INSERT INTO passages ("ID", "Title", "Author", "Source", "Fulltext", "Genre") VALUES (${row.id}, ${toSqlLiteral(
        row.title
      )}, ${toSqlLiteral(row.author)}, ${toSqlLiteral(row.source)}, ${toSqlLiteral(row.fulltext)}, ${toSqlLiteral(row.genre)});`
  )
  .join("\n");

const resetSql = `DROP TABLE IF EXISTS passages;\n${schemaSql}\n`;
const fullSql = `${resetSql}
BEGIN;
${insertSql}
COMMIT;
`;

mkdirSync(resolve(ROOT, "data"), { recursive: true });

const createDb = spawnSync("sqlite3", [DB_PATH], {
  encoding: "utf8",
  input: fullSql
});

if (createDb.status !== 0) {
  console.error(createDb.stderr || createDb.stdout);
  process.exit(createDb.status ?? 1);
}

writeFileSync(
  SOURCE_MANIFEST_PATH,
  JSON.stringify(
    classicalEntries.map((entry, index) => ({
      id: index + 1,
      title: entry.title,
      author: entry.author,
      source: entry.source,
      sourceUrl: entry.sourceUrl
    })),
    null,
    2
  )
);

const summary = spawnSync(
  "sqlite3",
  [
    DB_PATH,
    `SELECT "Genre" || '|' || COUNT(*) FROM passages GROUP BY "Genre" ORDER BY "Genre";`
  ],
  { encoding: "utf8" }
);

if (summary.status !== 0) {
  console.error(summary.stderr || summary.stdout);
  process.exit(summary.status ?? 1);
}

console.log(`Wrote ${rows.length} rows to ${DB_PATH}`);
console.log(summary.stdout.trim());
