// ============================================================
//  影片連結（由 site_writeback.py 自動回寫，也可以手動改）
//  youtube ：影片 ID 或網址      short  ：直式重點版（Shorts）ID
//  duration：片長 "6:35"          sections：各小節開始秒數（數量＝小節數），null 用 content.js 預估
//  noVoice ：無旁白版 ID          mp4    ：自架 MP4（沒有 YouTube 時才用）
// ============================================================

window.SERIES_PLAYLIST = ""; // 系列播放清單網址（公開或不公開後才填）
window.SERIES_TRAILER = "";  // 系列前導片 ID（延續型系列）

window.VIDEO_LINKS = {
  u01: { youtube: "_HL8nK2s5Xg", mp4: "", duration: "14:30", sections: [0, 107, 202, 319, 423, 524, 636, 732], noVoice: "", short: "" },
  u02: { youtube: "Xjk8YMBvR_Y", mp4: "", duration: "14:05", sections: [0, 84, 207, 320, 397, 547, 649, 730], noVoice: "", short: "" },
  u03: { youtube: "TKK7u5EgSq4", mp4: "", duration: "13:59", sections: [0, 67, 186, 274, 355, 455, 632, 720], noVoice: "", short: "" },
  u04: { youtube: "XVVjk7bJpKg", mp4: "", duration: "14:37", sections: [0, 92, 205, 315, 433, 561, 679, 777], noVoice: "", short: "" },
  u05: { youtube: "", mp4: "", duration: "", sections: null, noVoice: "", short: "" },
  u06: { youtube: "", mp4: "", duration: "", sections: null, noVoice: "", short: "" },
  u07: { youtube: "", mp4: "", duration: "", sections: null, noVoice: "", short: "" },
  u08: { youtube: "", mp4: "", duration: "", sections: null, noVoice: "", short: "" },
  u09: { youtube: "", mp4: "", duration: "", sections: null, noVoice: "", short: "" },
  u10: { youtube: "", mp4: "", duration: "", sections: null, noVoice: "", short: "" },
  u11: { youtube: "", mp4: "", duration: "", sections: null, noVoice: "", short: "" },
  u12: { youtube: "", mp4: "", duration: "", sections: null, noVoice: "", short: "" },
  u13: { youtube: "", mp4: "", duration: "", sections: null, noVoice: "", short: "" },
  u14: { youtube: "", mp4: "", duration: "", sections: null, noVoice: "", short: "" },
  u15: { youtube: "", mp4: "", duration: "", sections: null, noVoice: "", short: "" }
};
