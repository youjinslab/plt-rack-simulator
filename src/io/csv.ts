import { loadHeightOf, type Issue, type Result, type Scenario } from '../engine/types'
import { DISCLAIMER, SOURCE } from '../engine/notice'

type Cell = string | number

/** 엑셀이 수식으로 읽는 글자(= + - @ 탭 줄바꿈)로 시작하는 글자 값 앞에 ' 를 붙이고, 모든 칸을 따옴표로 감싼다 */
export function csvCell(v: Cell): string {
  let s = typeof v === 'number' ? (Number.isFinite(v) ? String(Math.round(v * 1000) / 1000) : '') : v
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s
  return '"' + s.replace(/"/g, '""') + '"'
}

export function buildCsv(s: Scenario, r: Result, issues: Issue[], calcVersion: string, now = new Date()): string {
  const rows: Cell[][] = [['구분', '항목', '값', '단위']]
  const add = (sec: string, item: string, value: Cell, unit = '') => rows.push([sec, item, value, unit])
  const wh = s.warehouse
  add('정보', '설정 이름', s.name)
  add('정보', '만든 시각', now.toISOString())
  add('정보', '계산 엔진', calcVersion)

  if (wh.sizeMode === 'area') {
    add('입력-창고', '면적', wh.areaValue, wh.areaUnit === 'pyeong' ? '평' : '㎡')
    add('입력-창고', '가로:세로 비율', `${wh.ratioW}:${wh.ratioL}`)
  } else {
    add('입력-창고', '가로', wh.widthM, 'm')
    add('입력-창고', '세로', wh.lengthM, 'm')
  }
  add('입력-창고', '창고 높이', wh.heightMm, 'mm')
  add('입력-창고', '천장 여유', wh.ceilingClearMm, 'mm')
  add('입력-창고', '보관:평치', `${wh.storageShare}:${wh.floorShare}`)
  const p = s.pallet
  add('입력-파렛트', '규격', p.preset)
  add('입력-파렛트', '가로×세로', `${p.widthMm}×${p.depthMm}`, 'mm')
  add('입력-파렛트', '파렛트 높이', p.palletHeightMm, 'mm')
  add('입력-파렛트', '적재물 높이', p.cargoHeightMm, 'mm')
  add('입력-파렛트', '전체 높이', loadHeightOf(p), 'mm')
  add('입력-랙', '랙 높이', s.rack.heightMm, 'mm')
  add('입력-랙', '독립형 칸폭', r.rackSpec.indBayMm, 'mm')
  add('입력-랙', '연결형 칸폭', r.rackSpec.conBayMm, 'mm')
  add('입력-랙', '연결형 칸당 파렛트', r.rackSpec.perConBay, '개')
  add('입력-랙', '랙 깊이', r.rackSpec.depthMm, 'mm')
  const c = s.clearance
  add('입력-통로', '통로 폭(설정)', c.aisleMm, 'mm')
  add('입력-통로', '통로 폭(적용)', r.aisleUsedMm, 'mm')
  add('입력-통로', '벽 ~ 랙 여유', c.wallToRackMm, 'mm')
  add('입력-통로', '벽쪽 끝 통로', c.endAisleEnabled ? c.endAisleMm : 0, 'mm')
  add('입력-통로', '교행 통로', c.crossAisleEnabled ? `${c.crossAisleMm}mm / 최대 ${c.maxRunMm}mm` : '없음')
  const k = s.columns
  add('입력-기둥', '기둥', k.enabled ? `간격 ${k.spanXMm}×${k.spanZMm} · 두께 ${k.sizeXMm}×${k.sizeZMm} · 첫 기둥 ${k.offsetXMm}/${k.offsetZMm}` : '없음')
  if (k.enabled) add('입력-기둥', '랙 배치', k.alignToColumns ? '통로 기둥 없는 배치(맞춤)' : '일반')
  add('입력-배치', '랙 방향', s.goal.orientation === 'alongL' ? '창고 세로와 나란히' : '창고 가로와 나란히')

  add('결과', '총 보관 PLT', r.total, 'PLT')
  add('결과', '줄 × 자리 × 단', `${r.rows} × ${r.slots} × ${r.levels}`)
  add('결과', '1단 PLT (차감 전)', r.grossPerLevel, 'PLT')
  add('결과', '기둥으로 뺀 자리/단', r.removedByColumnsPerLevel, 'PLT')
  add('결과', '통로 기둥 접근 제한/단', r.blockedByAislePerLevel, 'PLT')
  add('결과', '1단 PLT (차감 후)', r.netPerLevel, 'PLT')
  add('결과', '평당 PLT', r.perPyeong, 'PLT/평')
  add('결과', '면적', r.areaPyeong, '평')
  add('결과', '면적', r.areaM2, '㎡')
  add('결과', '창고 가로 × 세로', `${r.buildingWm.toFixed(1)} × ${r.buildingLm.toFixed(1)}`, 'm')
  add('결과', '랙 구역 가로 × 세로', `${(r.rackZoneWmm / 1000).toFixed(1)} × ${(r.rackZoneLmm / 1000).toFixed(1)}`, 'm')
  add('결과', '단 높이', r.levelPitchMm, 'mm')

  for (const cs of [...r.rowCases, ...r.slotCases])
    add('근거', `${cs.label} (고정 ${Math.round(cs.fixedLengthMm)} · 피치 ${Math.round(cs.pitchMm)})`, cs.total, cs.selected ? '채택' : '')
  for (const i of issues) add('경고', i.code, i.fix ? `${i.message} — ${i.fix}` : i.message)
  add('안내', '면책', DISCLAIMER)
  add('안내', '출처', SOURCE)
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
