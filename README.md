# PROJECT RAVEN · 프로젝트 레이븐

폐허가 된 항만에서 정체를 알 수 없는 신호가 들어온다. 레이븐은 기체를 조립하고, 어느 세력의 의뢰를 받아들일지 결정하며 신호의 근원을 추적한다.

[브라우저에서 플레이](https://project-raven-114582.pages.dev/) · [35초 트레일러 1080p](https://github.com/totokim222111/project-raven/releases/download/gameplay-35s/Project-Raven-35s.mp4) · [720p](media/Project-Raven-35s-720p.mp4)

30개 에피소드로 구성된 한국어 메카 액션 게임입니다. 데스크톱에서는 키보드와 마우스 또는 게임패드로, 모바일에서는 가로 화면 터치로 조작할 수 있습니다. WebXR 헤드셋에서는 HTTPS로 접속한 뒤 VR을 선택하세요.

## 로컬에서 플레이

Node.js 24와 Python 3.11을 사용해 빌드를 확인했습니다. 터미널에서 `python`과 `npm`을 실행할 수 있어야 합니다.

```sh
git clone https://github.com/totokim222111/project-raven.git
cd project-raven
npm ci
npm run dev
```

빌드가 끝나면 [로컬 게임](http://127.0.0.1:4196/)을 엽니다. 로컬 서버는 이 컴퓨터에서만 접속할 수 있습니다. 다른 기기에서 플레이하려면 `npm run build`로 만든 `dist/` 전체를 HTTPS 정적 서버에 올리세요.

## 빌드와 테스트

```sh
npm run build
python -m pip install Pillow
npm test
```

테스트는 먼저 생성한 `dist/`를 읽습니다. Pillow는 양안 영상 검사에 사용합니다.

| 경로 | 내용 |
| --- | --- |
| `engine/base/`, `engine/src/` | 공통 엔진 기반 코드와 렌더링, 전투, 입력 모듈 |
| `src/`, `sailings/` | 캠페인, 대사, 진행 조건, 임무별 지형과 연출 |
| `native/` | 격납고와 출격 화면 |
| `assets/` | 실행용 모델, 텍스처, 초상화, 배경음악, 효과음, 한국어 음성 |
| `tools/`, `tests/` | 빌드 도구와 회귀 테스트. 양산 적기 13종의 메시는 `node tools/build_watch.mjs`, 공용 장갑 텍스처는 `python tools/watch_trim.py`로 다시 만듭니다 |
| `media/` | 인게임 트레일러 |

실행용 에셋은 저장소에 포함되어 있습니다. 음성 녹음 세션, 편집용 미디어 원본, 제작 환경의 작업 기록은 포함하지 않습니다. 외부 소프트웨어와 에셋의 출처 및 이용 조건은 [고지 파일](assets/licenses/)을 확인하세요.
