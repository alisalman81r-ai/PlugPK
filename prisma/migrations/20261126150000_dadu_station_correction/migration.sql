-- Star Filling Station, Dadu: rechecked 26 November 2026.
--
-- The charger is real and its pin is right (paknev.com, the plus code PQ62+G96 and
-- SaraiCharge agree within 68 m), but the site is not shown to be a Shell station:
-- Shell Pakistan's own station locator lists no Shell site within 20 km of Dadu, and
-- SaraiCharge's photo shows a charger marked "Powered by Inverex EV". So "(Shell)" is
-- dropped from the name and the operator is set to Inverex EV (paknev.com's "Shell
-- Recharge" is kept in the description). The pin is not moved.
--
-- DATA ONLY. Guarded on the old name, so a row an operator has since edited is left alone.

UPDATE "Station"
SET "name" = 'Star Filling Station, Dadu',
    "street" = 'Indus Highway N-55 (Sehwan Road)',
    "network" = 'Inverex EV',
    "description" = 'DC charging, 30 kW. Plugs: CCS2. At Star Filling Station on the N-55 Indus Highway (Sehwan road), about 3.4 km south-west of Dadu city centre. paknev.com, checked by phone on 4 November 2026, lists one 30 kW gun, open 24 hours, Rs 110/kWh; SaraiCharge and chargepk.com give the same figures and price. The directories disagree on who runs the charger: paknev.com says Shell Recharge, chargepk.com and SaraiCharge Inverex EV, and a SaraiCharge photo shows a charger marked ''Powered by Inverex EV''. Shell Pakistan''s own station locator lists no Shell station in Dadu. The pin marks the charging site. Nothing reports this charger’s live status.',
    "updatedAt" = NOW()
WHERE "id" = 'rs-star-filling-station-dadu' AND "name" = 'Star Filling Station (Shell), Dadu';
