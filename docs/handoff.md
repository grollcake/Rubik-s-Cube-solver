# Rubik's Cube Solver — Handoff

## 현재 상태
**1-5단계 완료.** 3D 큐브 + orbit 카메라 + 키보드/면드래그로 레이어 회전 + 200ms ease-out 애니메이션. HUD/패널 UI는 여전히 골격만 있고 동작 안 함 (6단계).

- Dev server: `npm run dev` → http://localhost:5173/
- Type check: `npx tsc --noEmit` (clean)

## 결정사항 (확정)
- 큐브: **3×3 고정** (2×2/4×4 확장 안 함)
- 솔버: **한 수씩** 힌트 노출 (전체 해법 보기 토글 없음)
- 입력: **마우스 + 터치 모두 1급 시민**
- `docs/`와 `.agent-relay/`는 분리 운영 (사람용 워크플로우 문서는 `docs/` 유지). 결정 근거: `.agent-relay/relay.log` `task=0505-kmd`.

## 기술 스택
- Vite **7** + Vanilla TypeScript (Vite 8은 rolldown 네이티브 바인딩 문제로 다운그레이드함)
- Three.js (자체 OrbitControls 구현, examples 청크 안 씀)
- cubejs (Kociemba 2-phase, 아직 미사용 — 7단계에서)
- TS 5.6 (`erasableSyntaxOnly`는 5.8+ 옵션이라 tsconfig에서 뺌)

## Node 버전 주의
사용자 환경: Node **22.11.0**.
- Vite 7은 경고만 띄우고 동작함
- Vite 8은 `@rolldown/binding-win32-x64-msvc` 못 찾아서 실패
- Node 22.12+로 올리면 Vite 8 가능하지만, 굳이 할 필요 없음

## 파일 구조
```
src/
  main.ts                 # 진입점, scene/cube/orbit/animator/face-drag + 키보드 핸들러 + RAF 루프 (dt 기반)
  style.css               # 다크 테마, 글래스 패널 (HUD/panel)
  cube/
    moves.ts              # Face/Turn/Move 타입, moveRotation, faceLayer, moveLabel
    CubeState.ts          # cubiesInLayer, applyMoveLogical (정수 lattice 갱신)
  render/
    Scene.ts              # WebGLRenderer, PerspectiveCamera, 3-point lighting
    CubeMesh.ts           # 27개 cubie + sticker, FACES, COLORS
    OrbitControls.ts      # 커스텀 pointer 기반 orbit (beginExternalDrag 훅)
    Animator.ts           # pivot reparent + 200ms ease-out + 큐, attach()로 world transform 보존
    FaceDragControls.ts   # raycast sticker hit + swipe 방향 → 무브 추론
  solver/                 # (비어있음 — 7단계)
  ui/                     # (비어있음 — 6단계 부분, 9단계 폴리싱)
index.html                # #stage canvas + #hud + #panel (Scramble/Hint/Reset 버튼)
.claude/launch.json       # preview_start용 ("rubik" 이름, port 5173)
```

## 입력 방식
- **키보드**: U/D/L/R/F/B → 시계방향, **Shift+키** = prime (반시계), **Alt+키** = 180°
- **마우스/터치**: sticker 위에서 swipe → 면 회전. 큐브 빈 공간에서 드래그 = 카메라 orbit. `FaceDragControls`가 sticker hit 시 `OrbitControls.beginExternalDrag()` 호출해 orbit 가로채기.

## 핵심 데이터 구조
- `Cubie { group: THREE.Group; pos: { x, y, z } }` — `pos`는 **논리적 lattice 위치 (-1, 0, 1)**, Animator가 회전 끝낸 후 `applyMoveLogical`로 정수 갱신
- `Move { face: Face; turn: Turn }`, `Face = 'U'|'D'|'F'|'B'|'R'|'L'`, `Turn = 1 | -1 | 2`
- `moveRotation(move) → { axis, angle }`: angle 부호 = `-faceSign * turn * π/2` (turn=2는 ±π)
- `Animator.queue: Move[]` + `Animator.busy` — 연속 입력 시 큐잉, 트윈 중첩 방지

## tsconfig 주의
- `noUnusedLocals` / `noUnusedParameters` **켜져 있음** — 새 파일 만들 때 미사용 변수 조심
- `verbatimModuleSyntax` 켜져 있음 — 타입만 import할 땐 `import type` 써야 함

## Animator 디테일 (4단계에서 결정)
- `start(move)`: 영향받는 9개 cubie를 임시 pivot Group에 `attach()`로 reparent (world transform 유지)
- `update(dt)`: pivot.rotation을 ease-out cubic으로 보간 (200ms)
- `finish()`: cubies를 root로 다시 `attach()` back, `applyMoveLogical`로 lattice 좌표 정수 갱신, group.position을 정수로 set
- quaternion drift는 매 회전이 정확히 π/2 단위라 실용적으로 무시 가능

## FaceDragControls 디테일 (5단계)
- pointerdown: sticker raycast (capture 단계). 빈 공간 hit이면 즉시 반환 → orbit이 처리.
- pointerup: 화면 swipe → 카메라 basis로 world swipe 변환 → 클릭 면 평면에 투영 → `n × proj`로 회전축 결정 → cubie의 그 축 좌표로 layer 결정 → `(face, turn)` 산출
- 회전축 좌표가 0인 cubie (middle slice)는 무시 (M, S, E 슬라이스 미구현)
- 임계값: 10px 미만 swipe 무시

## 다음 작업 (6단계)
**목표: Scramble / Reset / HUD 동작화**

### 6단계 — UI 동작 + 상태 머신 (`src/ui/`, `src/cube/`)
- `src/cube/scramble.ts`: 랜덤 25수 (연속된 같은 face 회피 — `prevFace !== currentFace`)
- HUD 동작:
  - `00:00` 타이머: 첫 사용자 입력 시점 시작, solved 되면 정지. `requestAnimationFrame`보다 `setInterval(100ms)`이 정확.
  - `0 MOVES`: 무브 카운터. Animator에 `onMoveCommitted` 콜백 추가하거나 enqueue 시점에 카운트.
  - `SOLVED` 라벨: cubie pos가 모두 초기 위치이고 group.quaternion이 단위 쿼터니언일 때 SOLVED. 아니면 `SCRAMBLED`.
- 버튼:
  - **Scramble**: 25수 즉시 enqueue (Animator 큐가 처리). 카운터/타이머 리셋.
  - **Reset**: 모든 cubie를 초기 lattice 위치로 (애니메이션 없이 즉시 set), HUD 리셋.
  - **Hint**: 7단계까지 disable.

### 함정/주의
- **Three.js Group reparenting** 시 `attach()` 메서드 써야 world transform 유지됨 (이미 Animator에 적용)
- Scramble 25수가 큐에 쌓이면 ~5초 동안 입력 잠금 — Animator.busy 동안 키/드래그는 자동으로 무시되니 OK
- `isSolved()` 판정: cubie.pos 비교만으론 부족. group.quaternion이 단위가 아니면 회전된 상태. `quaternion.angleTo(identity) < ε` 체크.

## 7단계 이후 (참고)
- 7: cubejs `Cube.fromString(facelets).solve()` → 해법 시퀀스, "다음 한 수"만 노출. CubeMesh sticker 색 → facelet string 직렬화 함수 필요.
- 8: 힌트 — 해당 face 펄스 하이라이트 + 회전 방향 화살표 (TubeGeometry)
- 9: 폴리싱 — 라운드 베벨 큐비 (RoundedBoxGeometry), 환경맵, 미세 SSR 느낌

## 알려진 작은 이슈
- **FaceDragControls swipe 방향 매핑**: 기본 알고리즘(`n × proj`)으로 작동 확인했지만, 일부 swipe에서 사용자 직관과 부호가 다를 수 있음 (특히 코너 sticker). 실 사용해보면서 fine-tune 필요.
- 콘솔 깨끗함 (preview_console_logs error: 0건)
