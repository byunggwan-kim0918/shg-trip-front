// 공개 코스에 없는 장소 중 대화 예시와 로컬 일정이 함께 쓰는 지점.
// 광안리해수욕장 중심점 © OpenStreetMap contributors, openstreetmap.org/way/107642460
export const gwangalli = { name: '광안리해수욕장', lat: 35.15089, lng: 129.1191 };

export const placeAliases: Record<string, string> = {
  [gwangalli.name]: '광안리',
  강릉중앙시장: '중앙시장',
};
