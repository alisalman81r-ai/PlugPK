-- Car catalogue audit, 26 November 2026.
--
-- Every car was rechecked against the distributors' sites, their price lists and the
-- Pakistani motoring press. Prices shown as "(limited time)" are offers that are
-- labelled as such and were left alone. Corrected, each with its source in
-- data/research/catalogue-audit-2026-11-26.json and in CarChangeHistory:
--   Audi Q6 e-tron     -- Audi Pakistan sells the Signature (185 kW, PKR 27,650,000) and
--                         Performance (225 kW, PKR 36,200,000), not the quattro; the quattro's
--                         battery, range and performance figures are removed, not carried over.
--   BMW i7             -- facelift launched 21 Nov 2026 in three packages, PKR 65.2–70.8M
--                         (tentative, set in euros).
--   Alektra Solar 4-Door, Dongfeng Box -- prices per the current price lists.
--   Zeekr X battery 66 kWh; Chery Tiggo 8 PHEV 18.3 kWh and NEDC; Haval H6 PHEV 1,043 km
--   NEDC; Mercedes C-Class Electric DC 320 kW; Kia EV9 379 hp (282.6 kW); Rolls-Royce
--   Spectre 593 hp (442 kW); Nissan Sakura range on Japan's WLTC cycle.
--
-- DATA ONLY: no table or column changes. Guarded per field: each value changes only
-- while it still holds the figure it replaces, so an operator's later edit stays.

-- audi-q6-e-tron
UPDATE "Car" SET "variant" = 'Signature / Performance', "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "variant" IS NOT DISTINCT FROM 'quattro';
UPDATE "Car" SET "priceMin" = 27650000, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "priceMin" IS NOT DISTINCT FROM 48200000;
UPDATE "Car" SET "priceMax" = 36200000, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "priceMax" IS NOT DISTINCT FROM 48200000;
UPDATE "Car" SET "priceDisplay" = 'PKR 2.765–3.62 Cr', "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "priceDisplay" IS NOT DISTINCT FROM 'PKR 4.82 Cr';
UPDATE "Car" SET "power" = 248, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "power" IS NOT DISTINCT FROM 382;
UPDATE "Car" SET "motorPowerKw" = 185, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "motorPowerKw" IS NOT DISTINCT FROM 285;
UPDATE "Car" SET "batteryCapacity" = NULL, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "batteryCapacity" IS NOT DISTINCT FROM 94.9;
UPDATE "Car" SET "range" = NULL, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "range" IS NOT DISTINCT FROM 621;
UPDATE "Car" SET "rangeStandard" = NULL, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "rangeStandard" IS NOT DISTINCT FROM 'WLTP';
UPDATE "Car" SET "acceleration" = NULL, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "acceleration" IS NOT DISTINCT FROM 5.9;
UPDATE "Car" SET "topSpeed" = NULL, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "topSpeed" IS NOT DISTINCT FROM 210;
UPDATE "Car" SET "torque" = NULL, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "torque" IS NOT DISTINCT FROM 855;
UPDATE "Car" SET "dcCharging" = NULL, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "dcCharging" IS NOT DISTINCT FROM 270;
UPDATE "Car" SET "dcChargingMinutes" = NULL, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "dcChargingMinutes" IS NOT DISTINCT FROM 21;
UPDATE "Car" SET "realWorldRange" = NULL, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "realWorldRange" IS NOT DISTINCT FROM 535;
UPDATE "Car" SET "consumption" = NULL, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "consumption" IS NOT DISTINCT FROM 17.1;
UPDATE "Car" SET "kerbWeightKg" = NULL, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "kerbWeightKg" IS NOT DISTINCT FROM 2325;
UPDATE "Car" SET "acChargingHours" = NULL, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "acChargingHours" IS NOT DISTINCT FROM 10;
UPDATE "Car" SET "driveType" = NULL, "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "driveType" IS NOT DISTINCT FROM 'AWD (quattro)';
UPDATE "Car" SET "availability" = 'Sold new by Audi Pakistan (Premier Systems) as the Q6 SUV e-tron Signature (185 kW, PKR 27,650,000) and Q6 SUV e-tron Performance (225 kW, PKR 36,200,000), ex-factory, on the price list effective 7 July 2026. The Signature launched on 3 January 2026 at PKR 27,800,000. The Q6 e-tron quattro is not sold by Audi Pakistan.', "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "availability" IS NOT DISTINCT FROM 'Sold new by Audi Pakistan as the Q6 e-tron quattro.';
UPDATE "Car" SET "notes" = 'Audi Q6 SUV e-tron as sold in Pakistan, in two trims: Signature, 185 kW (about 248 hp), PKR 27,650,000; Performance, 225 kW (about 302 hp), PKR 36,200,000 — both ex-factory on Audi Pakistan''s price list effective 7 July 2026 (the Signature launched on 3 January 2026 at PKR 27,800,000). Built on Audi''s 800-volt PPE platform. Audi Pakistan has not published the battery, range, charging speed or performance of these two trims, so they are not listed here; the figures previously shown were for the Q6 e-tron quattro (100 kWh, 285 kW), which Audi Pakistan does not sell. Sources: pkrevenue.com and PakWheels (Audi Pakistan price list, July 2026), ProPakistani (launch, January 2026).', "updatedAt" = NOW() WHERE "slug" = 'audi-q6-e-tron' AND "notes" IS NOT DISTINCT FROM 'Audi Q6 e-tron quattro, the version Audi Pakistan sells, on the 800-volt PPE platform. Per ADAC: 100 kWh battery (94.9 kWh usable), 285 kW (387 PS / 382 hp) and 855 Nm, all-wheel drive, 0–100 km/h in 5.9 s, 210 km/h, 621 km WLTP at 17.1 kWh/100 km; PakNEV estimates about 535 km in real-world use. DC charging up to 270 kW with 10–80% in about 21 min; AC 11 kW, about 10 hours from empty. 4,771 × 1,939 × 1,685 mm on a 2,889 mm wheelbase, 184 mm ground clearance, 526 L boot plus a 64 L front trunk, 2,325 kg. PKR 48,200,000 ex-factory. Equipment includes the MMI panoramic display (11.9-inch virtual cockpit and 14.5-inch touchscreen), digital matrix LED headlights and OLED taillights, a 360° camera and a panoramic sunroof. Sources: ADAC, PakNEV, PakWheels.';
-- bmw-i7
UPDATE "Car" SET "variant" = '50 xDrive · Exclusive / Premium / M Sport', "updatedAt" = NOW() WHERE "slug" = 'bmw-i7' AND "variant" IS NOT DISTINCT FROM '50 xDrive';
UPDATE "Car" SET "priceMin" = 65224250, "updatedAt" = NOW() WHERE "slug" = 'bmw-i7' AND "priceMin" IS NOT DISTINCT FROM 69500000;
UPDATE "Car" SET "priceMax" = 70760000, "updatedAt" = NOW() WHERE "slug" = 'bmw-i7' AND "priceMax" IS NOT DISTINCT FROM 69500000;
UPDATE "Car" SET "priceDisplay" = 'PKR 6.52–7.08 Cr (tentative)', "updatedAt" = NOW() WHERE "slug" = 'bmw-i7' AND "priceDisplay" IS NOT DISTINCT FROM 'PKR 6.95 Cr';
UPDATE "Car" SET "availability" = 'On sale through Dewan Motors (BMW Pakistan): the facelifted i7 50 xDrive, launched on 21 November 2026 in Exclusive (PKR 65,224,250), Premium (PKR 67,710,000) and M Sport (PKR 70,760,000) packages. Prices are tentative, set in euros at Rs 305/EUR and final at the exchange rate on payment; booking 10%, delivery 4–5 months after production.', "updatedAt" = NOW() WHERE "slug" = 'bmw-i7' AND "availability" IS NOT DISTINCT FROM 'On sale through Dewan Motors (BMW Pakistan): the facelifted i7 50 xDrive at the official list price from 1 July 2026, with the last outgoing eDrive50 units offered at PKR 67,900,000 (September 2026, limited stock).';
-- alektra-solar-mini-x4
UPDATE "Car" SET "priceMin" = 1295000, "updatedAt" = NOW() WHERE "slug" = 'alektra-solar-mini-x4' AND "priceMin" IS NOT DISTINCT FROM 1345000;
UPDATE "Car" SET "priceMax" = 1395000, "updatedAt" = NOW() WHERE "slug" = 'alektra-solar-mini-x4' AND "priceMax" IS NOT DISTINCT FROM 1495000;
UPDATE "Car" SET "priceDisplay" = 'PKR 12.95–13.95 Lakh', "updatedAt" = NOW() WHERE "slug" = 'alektra-solar-mini-x4' AND "priceDisplay" IS NOT DISTINCT FROM 'PKR 13.45–14.95 Lakh';
-- dongfeng-box
UPDATE "Car" SET "priceMax" = 6800000, "updatedAt" = NOW() WHERE "slug" = 'dongfeng-box' AND "priceMax" IS NOT DISTINCT FROM 6875000;
UPDATE "Car" SET "priceDisplay" = 'PKR 55–68 Lakh', "updatedAt" = NOW() WHERE "slug" = 'dongfeng-box' AND "priceDisplay" IS NOT DISTINCT FROM 'PKR 55–68.75 Lakh';
-- zeekr-x
UPDATE "Car" SET "batteryCapacity" = 66, "updatedAt" = NOW() WHERE "slug" = 'zeekr-x' AND "batteryCapacity" IS NOT DISTINCT FROM 65;
-- chery-tiggo-8-phev
UPDATE "Car" SET "batteryCapacity" = 18.3, "updatedAt" = NOW() WHERE "slug" = 'chery-tiggo-8-phev' AND "batteryCapacity" IS NOT DISTINCT FROM 19.27;
UPDATE "Car" SET "rangeStandard" = 'NEDC', "updatedAt" = NOW() WHERE "slug" = 'chery-tiggo-8-phev' AND "rangeStandard" IS NOT DISTINCT FROM 'WLTP';
UPDATE "Car" SET "electricRangeStandard" = 'NEDC', "updatedAt" = NOW() WHERE "slug" = 'chery-tiggo-8-phev' AND "electricRangeStandard" IS NOT DISTINCT FROM 'WLTP';
-- haval-h6-phev
UPDATE "Car" SET "range" = 1043, "updatedAt" = NOW() WHERE "slug" = 'haval-h6-phev' AND "range" IS NOT DISTINCT FROM NULL;
UPDATE "Car" SET "rangeStandard" = 'NEDC', "updatedAt" = NOW() WHERE "slug" = 'haval-h6-phev' AND "rangeStandard" IS NOT DISTINCT FROM NULL;
-- mercedes-c-class-electric
UPDATE "Car" SET "dcCharging" = 320, "updatedAt" = NOW() WHERE "slug" = 'mercedes-c-class-electric' AND "dcCharging" IS NOT DISTINCT FROM NULL;
-- kia-ev9-gt-line
UPDATE "Car" SET "power" = 379, "updatedAt" = NOW() WHERE "slug" = 'kia-ev9-gt-line' AND "power" IS NOT DISTINCT FROM 398;
-- rolls-royce-spectre
UPDATE "Car" SET "power" = 593, "updatedAt" = NOW() WHERE "slug" = 'rolls-royce-spectre' AND "power" IS NOT DISTINCT FROM 601;
-- nissan-sakura
UPDATE "Car" SET "rangeStandard" = 'WLTC', "updatedAt" = NOW() WHERE "slug" = 'nissan-sakura' AND "rangeStandard" IS NOT DISTINCT FROM 'WLTP';
