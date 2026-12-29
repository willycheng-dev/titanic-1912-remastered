// Field notes for the live scenes, keyed by shot. Each one names its source.
// Where accounts differ, the text says so.
const inquiry = 'https://www.titanicinquiry.org/BOTInq/BOTReport/'
export const sources = {
  boats: ['British inquiry, 1912: lifeboats', inquiry + 'BOTRepBoats.php'],
  help: ['British inquiry, 1912: ships that could assist', inquiry + 'botRepAssist.php'],
  rescue: ['British inquiry, 1912: rescue', inquiry + 'botRepRescue.php'],
  hull: ['British inquiry, 1912: structure', inquiry + 'botRepStructure.php'],
  facts: ['Royal Museums Greenwich: Titanic fact sheet', 'https://www.rmg.co.uk/collections/research-guides/research-guide-d1-rms-titanic-fact-sheet'],
  stairs: ['Wikipedia: Grand Staircase of the Titanic', 'https://en.wikipedia.org/wiki/Grand_Staircase_of_the_Titanic'],
  rooms: ['Wikipedia: First-class facilities of the Titanic', 'https://en.wikipedia.org/wiki/First-class_facilities_of_the_Titanic'],
  bridge: ['Encyclopedia Titanica: On Titanic’s Bridge', 'https://www.encyclopedia-titanica.org/on-titanics-bridge.html'],
  light: ['NOAA Ocean Exploration: light in the ocean', 'https://oceanexplorer.noaa.gov/facts/light-distributed.html'],
  wreck: ['Woods Hole Oceanographic Institution: the 1985 discovery', 'https://www.whoi.edu/ocean-learning-hub/ocean-topics/ocean-human-lives/underwater-archaeology/rms-titanic/1985-discovery-of-rms-titanic/'],
  map: ['Woods Hole Oceanographic Institution: The Quest to Map Titanic', 'https://www.whoi.edu/oceanus/feature/the-quest-to-map-titanic/'],
  watch: ['US Senate inquiry, 1912: testimony of Frederick Fleet', 'https://www.titanicinquiry.org/USInq/AmInq04Fleet01.php'],
}
export const notes = {
  0: ['facts', '1912 年 4 月 10 日她離開南安普敦，隔天停靠昆士敦，接著駛向紐約。全長 269 公尺，總噸位 46,328。', 'She left Southampton on 10 April 1912, called at Queenstown the next day, then set out for New York. She was 269 metres long and measured 46,328 gross tons.'],
  1: ['facts', '她是貝爾法斯特哈蘭德與沃爾夫造船廠的第 401 號船，1911 年 5 月 31 日下水。', 'Harland & Wolff built her in Belfast as ship number 401. She was launched on 31 May 1911.'],
  2: ['bridge', '駕駛台左右兩側各有一座主傳令鐘，把車速命令送到機艙，機艙再撥動指針回覆。錶盤上列了十一種命令。', 'A main telegraph stood at each side of the bridge. It carried speed orders to the engine room, which moved a pointer in reply. The dial listed eleven orders.'],
  4: ['boats', '船上共有 20 艘小艇：14 艘救生艇、2 艘應急艇、4 艘折疊艇，合計可載 1,178 人。', 'She carried 20 boats: 14 lifeboats, 2 emergency boats and 4 collapsibles. Together they had room for 1,178 people.'],
  5: ['rooms', '頭等艙旅客在 A 甲板散步。鐵達尼號前半段加裝了擋風的玻璃窗，這是她和姊妹船奧林匹克號最容易分辨的地方。', 'First-class passengers walked here on A deck. The forward half was enclosed with glazed screens, which is the easiest way to tell her from her sister Olympic.'],
  7: ['stairs', '目前沒有已知的鐵達尼號大樓梯照片。今天的重建多半依據奧林匹克號的同款樓梯，這裡的模型也是詮釋。', 'No photograph of Titanic’s own staircase is known. Reconstructions rely on pictures of Olympic’s matching stairs, and this model is an interpretation too.'],
  9: ['stairs', '鐘旁的雕刻是「榮譽與光榮為時間加冕」。雕刻師查爾斯．威爾森回憶，船離港前來不及裝上鐘，當時可能只放了一面鏡子。', 'The carving shows Honour and Glory crowning Time. Its carver, Charles Wilson, recalled that the clock was not ready before she sailed, so a mirror may have hung in its place.'],
  16: ['rooms', 'B 甲板有兩間豪華套房，各附一段約 15 公尺長的私人散步甲板。', 'Two parlour suites on B deck each had a private promenade about 15 metres long.'],
  24: ['rooms', '巴黎咖啡廳在 B 甲板右舷，牆面是白色格架與攀藤。奧林匹克號當時還沒有這間咖啡廳。', 'Café Parisien stood on the starboard side of B deck, its walls covered in trellis and climbing plants. Olympic did not have one at the time.'],
  29: ['watch', '4 月 14 日晚間 11 點 40 分，瞭望員弗雷德里克．弗利特敲了三下鐘，並打電話通知駕駛台：前方有冰山。', 'At 11:40 pm on 14 April, lookout Frederick Fleet struck the bell three times and telephoned the bridge: iceberg ahead.'],
  31: ['hull', '船體以 15 道水密艙壁分隔。撞擊後，水進入的艙區超過了設計所能承受的範圍。', 'Fifteen watertight bulkheads divided the hull. The collision opened more compartments than the design could survive.'],
  32: ['help', '無線電室以呼號 MGY 發出求救，先用 CQD，後來也用了 SOS。卡柏菲亞號在 58 海里外收到，立刻轉向趕來。', 'The wireless room called for help as MGY, first with CQD and then with SOS as well. Carpathia heard it from 58 miles away and turned towards her.'],
  34: ['map', '殘骸分成兩大段，躺在海床上，相距約 600 公尺，各家數字略有不同。自由探索中保留龍骨牽連的戲劇化設定，影片分別追蹤兩段船身。', 'The wreck lies in two main parts, about 600 metres apart, though figures vary. The films track each half separately. Only the interactive reconstruction keeps them tethered to the seabed for dramatic effect.'],
  36: ['rescue', '英國調查報告記錄 712 人獲救，也有資料寫 705 人。超過 1,500 人罹難。', 'The British report counted 712 people saved. Other sources give 705. More than 1,500 died.'],
  38: ['light', '水下 200 到 1,000 公尺稱為微光帶，陽光已不足以進行光合作用。', 'Between 200 and 1,000 metres lies the twilight zone. Sunlight still arrives here, but too little for photosynthesis.'],
  39: ['light', '超過 1,000 公尺就完全沒有陽光。片中的光是為了讓人看見船身而加上的。', 'Below 1,000 metres no sunlight arrives at all. The light in this film was added so that the hull can be seen.'],
  43: ['wreck', '1985 年 9 月 1 日，美法聯合探測隊在約 3,800 公尺深處找到她。', 'A joint French and American expedition found her on 1 September 1985, about 3,800 metres down.'],
}
