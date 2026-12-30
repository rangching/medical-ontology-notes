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
  u05: { youtube: "ynx1dV2RZro", mp4: "", duration: "14:51", sections: [0, 94, 211, 315, 432, 543, 658, 787], noVoice: "", short: "" },
  u06: { youtube: "w8naIS0g1i8", mp4: "", duration: "14:44", sections: [0, 91, 199, 297, 425, 547, 672, 790], noVoice: "", short: "" },
  u07: { youtube: "GZYjFFNrnLM", mp4: "", duration: "14:30", sections: [0, 91, 190, 313, 414, 534, 643, 762], noVoice: "", short: "" },
  u08: { youtube: "FBxazRXrYqY", mp4: "", duration: "14:51", sections: [0, 96, 200, 315, 422, 567, 661, 792], noVoice: "", short: "" },
  u09: { youtube: "U2BcTSTOxKQ", mp4: "", duration: "14:44", sections: [0, 114, 230, 343, 468, 552, 670, 763], noVoice: "", short: "" },
  u10: { youtube: "IAvB9NM3-aY", mp4: "", duration: "14:50", sections: [0, 110, 212, 311, 401, 506, 665, 769], noVoice: "", short: "" },
  u11: { youtube: "eD56teYxLCw", mp4: "", duration: "14:38", sections: [0, 94, 205, 328, 435, 597, 716, 792], noVoice: "", short: "" },
  u12: { youtube: "aYqmhb9YE_8", mp4: "", duration: "14:26", sections: [0, 102, 184, 284, 393, 515, 637, 734], noVoice: "", short: "" },
  u13: { youtube: "5akrdCv_6xc", mp4: "", duration: "14:42", sections: [0, 79, 146, 269, 421, 554, 651, 795], noVoice: "", short: "" },
  u14: { youtube: "aZhHVCGSFuE", mp4: "", duration: "14:32", sections: [0, 95, 182, 287, 376, 531, 655, 759], noVoice: "", short: "" },
  u15: { youtube: "xLizhOcH50w", mp4: "", duration: "14:41", sections: [0, 109, 202, 318, 448, 549, 668, 756], noVoice: "", short: "" }
};
