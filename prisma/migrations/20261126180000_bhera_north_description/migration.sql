-- A-Charge, Bhera Service Area North (M-2): its full description back.
--
-- 20261126140000_station_sweep_pakistan added the Lahore-bound A-Charge unit and,
-- meaning to swap one sentence of the North unit's description ("paknev.com also
-- lists an A-Charge unit on the Lahore-bound side, which is not on the map...")
-- for a pointer to the new station, replaced the whole description with that
-- pointer. Power, plugs, opening hours and price were lost from the listing.
--
-- This puts the description back with only that sentence swapped.
--
-- DATA ONLY: no table or column changes. Only while the row still holds the
-- one-line text, so an operator's later edit is left alone; on a database that
-- never had the station it does nothing.

UPDATE "Station" SET "description" = 'DC fast charging, up to 120 kW. Plugs: CCS2. On the Islamabad-bound carriageway of the M-2, in the Bhera service area. paknev.com visited it on 9 August 2026 and lists two 120 kW guns, open 8am–8pm, Rs 150/kWh; chargepk.com lists it as “Dewan A-Charge”. A-Charge also runs a unit on the Lahore-bound side (see A-Charge, Bhera Service Area South). The pin marks the charging site. Nothing reports this charger’s live status.', "updatedAt" = NOW()
WHERE "id" = 'rs-a-charge-bhera-service-area-north-m-2' AND "description" = 'A-Charge also runs a unit on the Lahore-bound side (see A-Charge, Bhera Service Area South).';
