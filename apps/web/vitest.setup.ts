// 11/29 시험에서 서버끼리 부르는 실시간 서버 요청(lib/ban internal — 위치·내보내기 등)이 켜 둔 로컬 실시간 서버(8787)로 새지 않게
// 닿지 않는 주소로 돌린다 → 「실시간 서버에 닿지 못함」 길로 (위치를 보는 시험은 whereOf·fetch를 따로 흉내 낸다)
process.env.REALTIME_INTERNAL_URL ??= "http://127.0.0.1:9";
