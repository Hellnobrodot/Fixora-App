# Listing storage references

The upload picker uses the model and brand together. Capacity means internal storage, excluding RAM, SD cards, cloud plans and extended memory. These are documented configurations across markets. A listing still needs the seller to select the actual unit. Network lock and current carrier are unit-specific.

- [Apple identification table](https://support.apple.com/en-gb/108044), [18 Pro](https://www.apple.com/iphone-18-pro/specs/), [iPad comparison](https://www.apple.com/ipad/compare/), [mini 6](https://support.apple.com/en-us/111886), [Air](https://www.apple.com/macbook-air/specs/), [Pro](https://www.apple.com/macbook-pro/specs/). Plain iPhone 18 is absent from both Apple's identification and comparison tables. Do not reuse Pro capacities. The old 18 Duo alias refers to iPhone Duo.
- [Pixel technical specifications](https://support.google.com/pixelphone/answer/7158570?hl=en), [Samsung S26 specifications](https://www.samsung.com/uk/smartphones/galaxy-s26/specs/), Samsung S24 and S25 launch announcements. Where sources disagree use the documented subset, e.g. S26 and Flip6 start at 256GB.
- [GSMArena data snapshot](https://github.com/bytecharts/device_specs_gsmarena/tree/8be80e6dca116988484fb968add3d7a50e5f844b) by brand and model, Memory / Internal for Samsung, older Pixel, Motorola, Nokia, OnePlus, OPPO and Xiaomi. [Huawei records](https://github.com/ujjwalchhablani/GSMArena-Phone-Analysis/tree/HEAD/1.%20Scrape) use the Internal field.
- [TECNO](https://www.tecno-mobile.com/phones/tech-specs/techspecs/camon-40-premier-5g/) ROM on the model tech specs pages. [MobileDokan](https://www.mobiledokan.co/product/itel-a70/) Internal and [WhatMobile](https://www.whatmobile.com.pk/Tecno_Spark-20) Built-in entries by model for itel, Infinix and Tecno. Regional lists can differ.
- [Lenovo ThinkPad](https://psref.lenovo.com/syspool/Sys/PDF/ThinkPad/ThinkPad_T14_Gen_5_Intel/ThinkPad_T14_Gen_5_Intel_Spec.pdf) and [IdeaPad](https://psref.lenovo.com/syspool/Sys/PDF/IdeaPad/IdeaPad_Slim_3_15IRH8/IdeaPad_Slim_3_15IRH8_Spec.pdf), Storage Type. [Vivobook](https://www.asus.com/laptops/for-home/vivobook/asus-vivobook-15-x1504/techspec/), [Zephyrus](https://rog.asus.com/us/laptops/rog-zephyrus/rog-zephyrus-g14-2024/spec/) and [ProBook](https://www.hp.com/us-en/shop/pdp/hp-probook-450-156-inch-g10-notebook-pc) by configuration. Listed SSD options from LaptopMedia for [Pavilion](https://laptopmedia.com/series/hp-pavilion-15-15-eg3000/), [Aero](https://laptopmedia.com/series/hp-pavilion-aero-13-13-be0000/), [XPS](https://laptopmedia.com/series/dell-xps-13-9340/) and [Inspiron](https://laptopmedia.com/series/dell-inspiron-15-3520/). Laptop configurations include reseller upgrades.

When changing a model, update the database guard in a forward migration and run the catalog tests. Retain the legacy edit exemption for unchanged pairs.

## Checking a release

Run the mobile tests and the database check using a development database with the migrations applied.

```sh
node --test scripts/listing-details.test.mjs
catalog=$(node --input-type=module -e "import {deviceCatalog} from './data/listingDetails.ts'; console.log(JSON.stringify(deviceCatalog))")
psql -v ON_ERROR_STOP=1 -v catalog="$catalog" -f scripts/listing-capacities.sql
```

## Selectable models

The entries below cover the named models in the upload form. Other is available for a model outside the catalog. Its capacity stays blank.

### ASUS computers

| Model | Internal storage |
|---|---|
| Vivobook 15 X1504 | 128GB, 256GB, 512GB, 1TB |
| ROG Zephyrus G14 GA403UI-XS96 | 1TB |
| ROG Zephyrus G14 GA403UV-G14.R94060 | 1TB |
| ROG Zephyrus G14 GA403UI-G14.R94070 | 1TB |

### Apple computers

| Model | Internal storage |
|---|---|
| MacBook Air 13-inch (M5) | 512GB, 1TB, 2TB, 4TB |
| MacBook Air 15-inch (M5) | 512GB, 1TB, 2TB, 4TB |
| MacBook Pro 14-inch (M6) | 1TB, 2TB, 4TB |
| MacBook Pro 14-inch (M5 Pro) | 1TB, 2TB, 4TB |
| MacBook Pro 14-inch (M5 Max) | 2TB, 4TB, 8TB |
| MacBook Pro 16-inch (M5 Pro) | 1TB, 2TB, 4TB |
| MacBook Pro 16-inch (M5 Max) | 2TB, 4TB, 8TB |

### Dell computers

| Model | Internal storage |
|---|---|
| Inspiron 15 3520 | 256GB, 512GB, 1TB, 2TB |
| XPS 13 9340 | 512GB, 1TB, 2TB, 4TB |

### HP computers

| Model | Internal storage |
|---|---|
| Pavilion 15 (15-eg3000) | 256GB, 512GB, 1TB, 2TB, 4TB |
| Pavilion Aero 13 (13-be0000) | 256GB, 512GB, 1TB, 2TB |
| ProBook 450 G10 Wolf Pro (i7-1355U, 32GB RAM) | 1TB |

### Lenovo computers

| Model | Internal storage |
|---|---|
| ThinkPad T14 Gen 5 Intel | 256GB, 512GB, 1TB, 2TB |
| IdeaPad Slim 3 15IRH8 | 256GB, 512GB, 1TB |

### Apple phones

| Model | Internal storage |
|---|---|
| iPhone 18 Pro | 256GB, 512GB, 1TB, 2TB |
| iPhone 18 Pro Max | 256GB, 512GB, 1TB, 2TB |
| iPhone 18 Pro Max (US) | 256GB, 512GB, 1TB, 2TB |
| iPhone Duo | 256GB, 512GB, 1TB, 2TB |
| iPhone 17e | 256GB, 512GB |
| iPhone 17 | 256GB, 512GB |
| iPhone Air | 256GB, 512GB, 1TB |
| iPhone 17 Pro | 256GB, 512GB, 1TB |
| iPhone 17 Pro Max | 256GB, 512GB, 1TB, 2TB |
| iPhone 16e | 128GB, 256GB, 512GB |
| iPhone 16 | 128GB, 256GB, 512GB |
| iPhone 16 Plus | 128GB, 256GB, 512GB |
| iPhone 16 Pro | 128GB, 256GB, 512GB, 1TB |
| iPhone 16 Pro Max | 256GB, 512GB, 1TB |
| iPhone 15 | 128GB, 256GB, 512GB |
| iPhone 15 Plus | 128GB, 256GB, 512GB |
| iPhone 15 Pro | 128GB, 256GB, 512GB, 1TB |
| iPhone 15 Pro Max | 256GB, 512GB, 1TB |
| iPhone 14 | 128GB, 256GB, 512GB |
| iPhone 14 Plus | 128GB, 256GB, 512GB |
| iPhone 14 Pro | 128GB, 256GB, 512GB, 1TB |
| iPhone 14 Pro Max | 128GB, 256GB, 512GB, 1TB |
| iPhone 13 | 128GB, 256GB, 512GB |
| iPhone 13 mini | 128GB, 256GB, 512GB |
| iPhone 13 Pro | 128GB, 256GB, 512GB, 1TB |
| iPhone 13 Pro Max | 128GB, 256GB, 512GB, 1TB |
| iPhone 12 | 64GB, 128GB, 256GB |
| iPhone 12 mini | 64GB, 128GB, 256GB |
| iPhone 12 Pro | 128GB, 256GB, 512GB |
| iPhone 12 Pro Max | 128GB, 256GB, 512GB |
| iPhone 11 | 64GB, 128GB, 256GB |
| iPhone 11 Pro | 64GB, 256GB, 512GB |
| iPhone 11 Pro Max | 64GB, 256GB, 512GB |
| iPhone X | 64GB, 256GB |
| iPhone XR | 64GB, 128GB, 256GB |
| iPhone XS | 64GB, 256GB, 512GB |
| iPhone XS Max | 64GB, 256GB, 512GB |
| iPhone 8 | 64GB, 128GB, 256GB |
| iPhone 8 Plus | 64GB, 128GB, 256GB |
| iPhone SE (2nd generation) | 64GB, 128GB, 256GB |
| iPhone SE (3rd generation) | 64GB, 128GB, 256GB |
| iPhone 7 | 32GB, 128GB, 256GB |
| iPhone 7 Plus | 32GB, 128GB, 256GB |
| iPhone 6 | 16GB, 32GB, 64GB, 128GB |
| iPhone 6 Plus | 16GB, 64GB, 128GB |
| iPhone 6s | 16GB, 32GB, 64GB, 128GB |
| iPhone 6s Plus | 16GB, 32GB, 64GB, 128GB |
| iPhone SE (1st generation) | 16GB, 32GB, 64GB, 128GB |
| iPhone 5 | 16GB, 32GB, 64GB |
| iPhone 5c | 8GB, 16GB, 32GB |
| iPhone 5s | 16GB, 32GB, 64GB |
| iPhone 4 | 8GB, 16GB, 32GB |
| iPhone 4s | 8GB, 16GB, 32GB, 64GB |
| iPhone 3G | 8GB, 16GB |
| iPhone 3GS | 8GB, 16GB, 32GB |
| iPhone 2G | 4GB, 8GB, 16GB |

### Google phones

| Model | Internal storage |
|---|---|
| Pixel 11 Pro Fold | 256GB, 512GB, 1TB |
| Pixel 10a | 128GB, 256GB |
| Pixel 10 Pro Fold | 256GB, 512GB, 1TB |
| Pixel 10 Pro XL | 256GB, 512GB, 1TB |
| Pixel 10 Pro | 128GB, 256GB, 512GB, 1TB |
| Pixel 10 | 128GB, 256GB |
| Pixel 9a | 128GB, 256GB |
| Pixel 9 Pro Fold | 256GB, 512GB |
| Pixel 9 Pro XL | 128GB, 256GB, 512GB, 1TB |
| Pixel 9 Pro | 128GB, 256GB, 512GB, 1TB |
| Pixel 9 | 128GB, 256GB |
| Pixel 8a | 128GB, 256GB |
| Pixel 8 Pro | 128GB, 256GB, 512GB, 1TB |
| Pixel 8 | 128GB, 256GB |
| Pixel 7a | 128GB |
| Pixel 7 Pro | 128GB, 256GB, 512GB |
| Pixel 7 | 128GB, 256GB |
| Pixel 6a | 128GB |
| Pixel 6 Pro | 128GB, 256GB, 512GB |
| Pixel 6 | 128GB, 256GB |
| Pixel 5 | 128GB |
| Pixel 4a 5G | 128GB |
| Pixel 4a | 128GB |
| Pixel 4 XL | 64GB, 128GB |
| Pixel 4 | 64GB, 128GB |
| Pixel 3a XL | 64GB |
| Pixel 3a | 64GB |
| Pixel 3 XL | 64GB, 128GB |
| Pixel 3 | 64GB, 128GB |

### Huawei phones

| Model | Internal storage |
|---|---|
| P30 Pro | 128GB, 256GB, 512GB |
| P40 | 128GB, 256GB |
| P50 Pro | 128GB, 256GB, 512GB |
| Mate 50 | 128GB, 256GB, 512GB |
| Mate 60 Pro | 256GB, 512GB, 1TB |
| P40 4G | 128GB |

### Infinix phones

| Model | Internal storage |
|---|---|
| Hot 50 | 128GB |
| Hot 40 | 128GB, 256GB |
| Note 40 | 256GB |
| Note 50 | 256GB |
| Zero 30 | 256GB |
| Smart 9 | 64GB, 128GB |
| Hot 50 4G | 128GB, 256GB |
| Note 40 5G | 256GB, 512GB |
| Zero 30 4G | 256GB |

### Motorola phones

| Model | Internal storage |
|---|---|
| Moto G54 | 128GB, 256GB |
| Moto G84 | 256GB |
| Edge 50 | 256GB, 512GB |
| Razr 50 | 256GB, 512GB |

### Nokia phones

| Model | Internal storage |
|---|---|
| G22 | 64GB, 128GB, 256GB |
| G42 | 128GB, 256GB |
| C32 | 64GB, 128GB |
| XR21 | 128GB |

### OPPO phones

| Model | Internal storage |
|---|---|
| A58 4G | 128GB, 256GB |
| A78 4G | 128GB, 256GB |
| A78 | 128GB, 256GB |
| Reno 11 | 128GB, 256GB |
| Reno 12 | 256GB, 512GB |
| Find X7 | 256GB, 512GB, 1TB |
| A58 | 128GB, 256GB |

### OnePlus phones

| Model | Internal storage |
|---|---|
| OnePlus 13 | 256GB, 512GB, 1TB |
| OnePlus 12 | 256GB, 512GB, 1TB |
| OnePlus 11 | 128GB, 256GB, 512GB |
| Nord 4 | 128GB, 256GB, 512GB |
| Nord CE 3 | 128GB, 256GB |

### Samsung phones

| Model | Internal storage |
|---|---|
| Galaxy S26 Ultra | 256GB, 512GB, 1TB |
| Galaxy S26+ | 256GB, 512GB |
| Galaxy S26 | 256GB, 512GB |
| Galaxy S25 Ultra | 256GB, 512GB, 1TB |
| Galaxy S25+ | 256GB, 512GB |
| Galaxy S25 | 128GB, 256GB, 512GB |
| Galaxy S24 Ultra | 256GB, 512GB, 1TB |
| Galaxy S24+ | 256GB, 512GB |
| Galaxy S24 | 128GB, 256GB, 512GB |
| Galaxy S23 Ultra | 256GB, 512GB, 1TB |
| Galaxy S23+ | 256GB, 512GB |
| Galaxy S23 | 128GB, 256GB, 512GB |
| Galaxy S22 Ultra | 128GB, 256GB, 512GB, 1TB |
| Galaxy S22+ | 128GB, 256GB |
| Galaxy S22 | 128GB, 256GB |
| Galaxy S21 Ultra 5G | 128GB, 256GB, 512GB |
| Galaxy S21 FE 5G | 128GB, 256GB |
| Galaxy S21 5G | 128GB, 256GB |
| Galaxy S21 | 128GB, 256GB |
| Galaxy S21+ 5G | 128GB, 256GB |
| Galaxy S20 Ultra 5G | 128GB, 256GB, 512GB |
| Galaxy S20 Ultra | 128GB, 512GB |
| Galaxy S20 FE 5G | 128GB, 256GB |
| Galaxy S20 FE 2022 | 128GB |
| Galaxy S20 FE | 128GB, 256GB |
| Galaxy S20 5G UW | 128GB |
| Galaxy S20 5G | 128GB |
| Galaxy S20 | 128GB |
| Galaxy S20+ 5G | 128GB, 256GB, 512GB |
| Galaxy S20+ | 128GB |
| Galaxy Z Fold7 | 256GB, 512GB, 1TB |
| Galaxy Z Fold6 | 256GB, 512GB, 1TB |
| Galaxy Z Fold5 | 256GB, 512GB, 1TB |
| Galaxy Z Fold4 | 256GB, 512GB, 1TB |
| Galaxy Z Flip7 | 256GB, 512GB |
| Galaxy Z Flip6 | 256GB, 512GB |
| Galaxy Z Flip5 | 256GB, 512GB |
| Galaxy Z Flip4 | 128GB, 256GB, 512GB |
| Galaxy A56 | 128GB, 256GB |
| Galaxy A55 | 128GB, 256GB |
| Galaxy A54 | 128GB, 256GB |
| Galaxy A35 | 128GB, 256GB |
| Galaxy A34 | 128GB, 256GB |
| Galaxy A25 | 128GB, 256GB |
| Galaxy A15 5G | 64GB, 128GB, 256GB |
| Galaxy A15 | 128GB, 256GB |
| Galaxy A14 5G | 64GB, 128GB |
| Galaxy A14 | 64GB, 128GB |
| Galaxy Note20 Ultra 5G | 128GB, 256GB, 512GB |
| Galaxy Note20 Ultra | 256GB, 512GB |
| Galaxy Note20 5G | 128GB, 256GB |
| Galaxy Note20 | 256GB |
| Galaxy Note10 5G | 256GB |
| Galaxy Note10 | 256GB |
| Galaxy Note9 | 128GB, 512GB |
| Galaxy Note8 | 64GB, 128GB, 256GB |
| Galaxy M55 | 128GB, 256GB |
| Galaxy M35 | 128GB, 256GB |
| Galaxy M15 | 128GB, 256GB |

### Tecno phones

| Model | Internal storage |
|---|---|
| Camon 40 Premier | 256GB |
| Camon 40 | 128GB, 256GB |
| Camon 30 Premier | 512GB |
| Camon 30 | 256GB |
| Camon 20 | 256GB |
| Spark 40 | 128GB, 256GB |
| Spark 30 | 128GB, 256GB |
| Spark 20 | 128GB, 256GB |
| Spark 10 | 128GB |
| Phantom V Fold2 | 512GB |
| Phantom V Flip2 | 256GB |

### Xiaomi phones

| Model | Internal storage |
|---|---|
| Redmi Note 14 5G | 128GB, 256GB, 512GB |
| Redmi Note 14 4G | 128GB, 256GB |
| Redmi Note 13 4G | 128GB, 256GB, 512GB |
| Redmi Note 13 | 128GB, 256GB, 512GB |
| Redmi 13C 5G | 64GB, 128GB, 256GB |
| Redmi 13C | 128GB, 256GB |
| Xiaomi 14 | 256GB, 512GB, 1TB |
| Xiaomi 15 | 256GB, 512GB, 1TB |
| POCO X6 | 256GB, 512GB |

### itel phones

| Model | Internal storage |
|---|---|
| A70 | 128GB, 256GB |
| A80 | 128GB |
| P55 | 128GB, 256GB |
| S23 | 128GB, 256GB |
| S24 | 128GB, 256GB |

### Apple tablets

| Model | Internal storage |
|---|---|
| iPad Pro 13-in. (M5) | 256GB, 512GB, 1TB, 2TB |
| iPad Pro 11-in. (M5) | 256GB, 512GB, 1TB, 2TB |
| iPad Air 13-in. (M4) | 128GB, 256GB, 512GB, 1TB |
| iPad Air 11-in. (M4) | 128GB, 256GB, 512GB, 1TB |
| iPad (A16) | 128GB, 256GB, 512GB |
| iPad mini (A20 Pro) | 128GB, 256GB, 512GB |
| iPad Pro 13-in. (M4) | 256GB, 512GB, 1TB, 2TB |
| iPad Pro 12.9-in. (6th generation) | 128GB, 256GB, 512GB, 1TB, 2TB |
| iPad Pro 12.9-in. (5th generation) | 128GB, 256GB, 512GB, 1TB, 2TB |
| iPad Pro 12.9-in. (4th generation) | 128GB, 256GB, 512GB, 1TB |
| iPad Pro 12.9-in. (3rd generation) | 64GB, 256GB, 512GB, 1TB |
| iPad Pro 12.9-in. (2nd generation) | 64GB, 256GB, 512GB |
| iPad Pro 12.9-in. (1st generation) | 32GB, 128GB, 256GB |
| iPad Pro 11-in. (M4) | 256GB, 512GB, 1TB, 2TB |
| iPad Pro 11-in. (4th generation) | 128GB, 256GB, 512GB, 1TB, 2TB |
| iPad Pro 11-in. (3rd generation) | 128GB, 256GB, 512GB, 1TB, 2TB |
| iPad Pro 11-in. (2nd generation) | 128GB, 256GB, 512GB, 1TB |
| iPad Pro 11-in. (1st generation) | 64GB, 256GB, 512GB, 1TB |
| iPad Pro 10.5-in. | 64GB, 256GB, 512GB |
| iPad Pro 9.7-in. | 32GB, 128GB, 256GB |
| iPad Air 13-in. (M3) | 128GB, 256GB, 512GB, 1TB |
| iPad Air 11-in. (M3) | 128GB, 256GB, 512GB, 1TB |
| iPad Air 13-in. (M2) | 128GB, 256GB, 512GB, 1TB |
| iPad Air 11-in. (M2) | 128GB, 256GB, 512GB, 1TB |
| iPad Air (5th generation) | 64GB, 256GB |
| iPad Air (4th generation) | 64GB, 256GB |
| iPad Air (3rd generation) | 64GB, 256GB |
| iPad Air 2 | 16GB, 64GB, 128GB |
| iPad Air (1st generation) | 16GB, 32GB, 128GB |
| iPad (10th generation) | 64GB, 256GB |
| iPad (9th generation) | 64GB, 256GB |
| iPad (8th generation) | 32GB, 128GB |
| iPad (7th generation) | 32GB, 128GB |
| iPad (6th generation) | 32GB, 128GB |
| iPad (5th generation) | 32GB, 128GB |
| iPad mini (A17 Pro) | 128GB, 256GB, 512GB |
| iPad mini 2021 | 64GB, 256GB |
| iPad mini (5th generation) | 64GB, 256GB |
| iPad mini 4 | 16GB, 64GB, 128GB |
| iPad mini 3 | 16GB, 64GB, 128GB |
| iPad mini 2 | 16GB, 32GB, 64GB, 128GB |

### Samsung tablets

| Model | Internal storage |
|---|---|
| Galaxy Tab S9 | 128GB, 256GB |
| Galaxy Tab S10+ | 256GB, 512GB |
| Galaxy Tab A9 | 64GB, 128GB |
| Galaxy Tab A9+ | 64GB, 128GB, 256GB |
| Galaxy Tab S11 | 128GB, 256GB, 512GB |
