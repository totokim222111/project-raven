# 전투 녹음과 편집

Gulf Sortie의 무기와 추진음은 아래 원본 녹음 및 디자인 음원을 잘라 겹친 게임용 믹스입니다. 독립적인 발사, 발사관 작동, 비행 중인 탄체의 모터, 접촉, 파괴와 잔해의 접지를 각 전투 사건에 맞춰 재생합니다.

## Sonniss GameAudioGDC

Sonniss에서 공개한 **2017·2024 GameAudioGDC 번들** 중 27개 WAV를 사용했습니다. 이 번들의 라이선스는 무료·상용 게임에 맞춘 편집과 동기화를 허용합니다. 저작권은 각 원제작자에게 있습니다. 원본은 Sonniss에서 받을 수 있으며, 게임 ZIP에는 편집한 게임 오디오만 들어 있습니다. 원본과 편집분을 별도 사운드 라이브러리로 제공하는 권리는 원제작자에게 있습니다. [공식 무료 번들](https://sonniss.com/gameaudiogdc/) · [GameAudioGDC 이용 조건](https://sonniss.com/gdc-bundle-license/)

| 원제작자 / 번들 안의 라이브러리 | 제작에 사용한 부분 |
| --- | --- |
| Double Trouble Audio · Tanks and Jet · 2017 | 스웨덴 현장에서 XY 스테레오로 녹음한 JAS 39 통과·감속과 전차포 발사. 돌입 추진기의 흡기·점화·순항·감속과 중포의 압력파에 사용했습니다. [제작자가 공개한 녹음 설명](https://sonniss.com/sound-effects/tanks-jet/) |
| Dramatic Cat · Saiga-12, SVD Dragunov · 2024 | 약 1m·30m 거리에서 녹음한 서로 다른 개별 발사, 설계된 라이플 코어와 약실 배출의 기계음을 기관·점사·폐쇄기 및 야외 잔향에 사용했습니다. |
| Pole Position Production · Dan Wesson .445 SuperMag · 2024 | 근접 마이크로 수음한 서로 다른 단발을 투척기 발사, 바주카의 첫 압력과 반동에 사용했습니다. |
| Bluezone Corporation · High Voltage, Industrial Lever Switch, Steampunk Machines, Steampunk Weapon And Textures, Tiny Gears, Stone Impact · 2024 | 전기 아크와 지글거림, 차단 레버, 기어, 기계 구동과 강철 막대의 충격. 그레네이드·경량 사출장치·에너지 무장에는 제작자가 설계한 포성도 겹쳤습니다. |
| Just Sound Effects · Melee Weapons, Steampunk Gadgets · 2024 | 실제 금속 방패를 때린 여러 번의 소리, 검날을 끄는 마찰음, 증기 방출 및 도탄. 근접 스윙·장갑 접촉·추진 밸브에 사용했습니다. |
| Mechanical Wave · Torturing Metal, Cinematic Feel · 2024 | 고철이 떨어지고 부딪히는 금속음, 금속판 충격과 설계된 강한 통과음을 중장갑·근접·파편 접지 및 추진 꼬리에 사용했습니다. |
| David Dumais Audio · Explosion SFX Pack · 2024 | 폭압과 금속·유리의 차량 파괴를 편집해 중형·중장·보스의 단계별 2차 점화와 장갑 붕괴에 사용했습니다. |
| Jake Fielding · Haunted Metal Vol. 1 · 2024 | 저음이 길게 이어지는 시네마틱 금속 충격을 너클 타격, 스태거, 보스 노심의 공간 꼬리에 사용했습니다. |

## 조준 컴퓨터의 응답음

**Crunchy Mech Blip**은 Bendle이 Armored Core에서 영감을 받아 직접 제작한 CC0 음원입니다. Freesound가 제공하는 고품질 미리듣기에서 두 짧은 펄스를 잘라 음역을 조정하고 실제 릴레이 소리를 겹쳤습니다. 전투 화면에서 적색 표적 고정이 확인될 때 재생합니다. [원작자 설명 및 공개 미리듣기](https://freesound.org/people/Bendle/sounds/671969/) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

## 기존 프로젝트의 추가 재료

다음 CC0 음원도 위 녹음과 함께 사용했습니다.

| 자료 / 제작자 | 편집 용도 | 배포처와 라이선스 |
| --- | --- | --- |
| **100 CC0 SFX**, rubberduck | 유리가 깨지는 소리의 원근 레이어 | [제작자 배포 페이지](https://opengameart.org/content/100-cc0-sfx) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| **Sci-Fi Sounds**, Kenney | 펄스·레이저·파동·순항의 디자인 음색 | [제작자 배포 페이지](https://opengameart.org/content/sci-fi-sounds) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| **Rocket Engine**, theMinesAreShakin | 추진기 모터와 배기의 저음 레이어 | [제작자 배포 페이지](https://opengameart.org/content/rocket-engine) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| **Swishes Sound Pack**, artisticdude | 검·채찍·순간 가속의 짧은 공기 움직임 | [제작자 배포 페이지](https://opengameart.org/content/swishes-sound-pack) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

소스판의 `art-source/gdc-recordings.json`에는 사용한 27개 파일의 번들·원래 이름·SHA-256이 있습니다. `art-source/build-mech-audio.py`는 원본 구간, 편집, 처리와 LAME 고품질 VBR 인코딩을 재현합니다.

