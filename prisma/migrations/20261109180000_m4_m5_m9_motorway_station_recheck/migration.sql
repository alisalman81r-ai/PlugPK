-- M-4, M-5 and M-9 motorway recheck, 9 November 2026: four stations corrected, and the
-- Kallar Kahar (M-2, Islamabad-bound) phone set to Plug Point's number. No stations added:
-- the one corridor candidate (Centre Point Hotel, Gojra) has listing pins 4.6 km apart.
--
-- DATA ONLY: no table or column changes.
--
-- Painsra, Abdul Hakim and Zahir Pir were confirmed as stored by paknev.com (visits and
-- calls, August 2026), chargepk.com and SaraiCharge driver entries. Al-Madina, Nooriabad
-- carried 150 kW from SaraiCharge's copy of an older chargepk.com listing; chargepk.com
-- now lists 50 kW and paknev.com 60 kW, so the power is shown as not stated.
--
-- Guards: every UPDATE matches the value found wrong (NULL with IS NULL); each
-- description paragraph is added once. Evidence per field: data/stations.json.

UPDATE "Connector" SET "maxPowerKw" = 0 WHERE "id" = 'rs-al-madina-cng-nooriabad-m-9-c0' AND "maxPowerKw" = 150;
UPDATE "Connector" SET "ports" = 1, "availablePorts" = 1 WHERE "id" = 'rs-al-madina-cng-nooriabad-m-9-c0' AND "ports" = 2;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: the 150 kW and two points shown before came from SaraiCharge’s copy of an older chargepk.com listing. chargepk.com now lists 50 kW, and paknev.com, checked by phone on 13 October 2026, lists one 60 kW CCS2 gun on the Karachi-bound side and reports it out of service. The power is shown as not stated until the sources agree.', "updatedAt" = NOW() WHERE "id" = 'rs-al-madina-cng-nooriabad-m-9' AND position('Rechecked 9 November 2026:' in "description") = 0;
UPDATE "Station" SET "network" = 'A-Charge', "updatedAt" = NOW() WHERE "id" = 'rs-ali-baba-cng-nooriabad-m-9' AND "network" = 'Ali Baba CNG';
UPDATE "Station" SET "website" = 'https://acharge.com.pk/', "updatedAt" = NOW() WHERE "id" = 'rs-ali-baba-cng-nooriabad-m-9' AND "website" IS NULL;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: paknev.com, checked by phone on 26 August 2026, names A-Charge as the charger’s operator at the Ali Baba CNG forecourt and confirms two 150 kW CCS2 guns, as SaraiCharge does (one driver confirmed it working).', "updatedAt" = NOW() WHERE "id" = 'rs-ali-baba-cng-nooriabad-m-9' AND position('Rechecked 9 November 2026:' in "description") = 0;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: paknev.com lists this charger as “PSO Sher Shah (Towards Multan)”, 64 m from the pin, with two guns at 130 kW and the numbers 0800 03000 and 0308 4754594; it has not dated a check. chargepk.com and SaraiCharge (one driver confirmed it working) list 60 kW, which is kept.', "updatedAt" = NOW() WHERE "id" = 'rs-hubco-green-multan-service-area-north-m-5' AND position('Rechecked 9 November 2026:' in "description") = 0;
UPDATE "Station" SET "phone" = '03375836687', "updatedAt" = NOW() WHERE "id" = 'rs-nha-ev-network-kallar-kahar-service-area-north-m-2' AND "phone" = '03195419043';
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Phone rechecked 9 November 2026: the number shown is Plug Point’s, from paknev.com’s visit on 9 August 2026. chargepk.com lists 0319 5419043 for both Kallar Kahar sites under “NHA EV Network”.', "updatedAt" = NOW() WHERE "id" = 'rs-nha-ev-network-kallar-kahar-service-area-north-m-2' AND position('Phone rechecked 9 November 2026:' in "description") = 0;
