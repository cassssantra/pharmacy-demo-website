-- Run once for a fresh demo, not needed if real records exist.
INSERT INTO licenses(type,number,holder,authority,issue,expiry,address,status)
SELECT 'Form 20 · Retail drug license','DEMO-UP-20-0001','Medora Pharmacy (Demo)','Sample licensing authority','2026-04-01','2031-03-31','Demo storefront, Greater Noida, Uttar Pradesh','Sample record'
WHERE NOT EXISTS (SELECT 1 FROM licenses WHERE number='DEMO-UP-20-0001');
INSERT INTO licenses(type,number,holder,authority,issue,expiry,address,status)
SELECT 'Form 21 · Retail drug license','DEMO-UP-21-0002','Medora Pharmacy (Demo)','Sample licensing authority','2026-04-01','2031-03-31','Demo storefront, Greater Noida, Uttar Pradesh','Sample record'
WHERE NOT EXISTS (SELECT 1 FROM licenses WHERE number='DEMO-UP-21-0002');
INSERT INTO pharmacists(name,qualification,registration,authority,status,hours)
SELECT 'Ananya Sharma','D.Pharm','DEMO-PH-001','Sample pharmacy council','Appointed','Mon–Sat · 8 AM–2 PM'
WHERE NOT EXISTS (SELECT 1 FROM pharmacists WHERE registration='DEMO-PH-001');
INSERT INTO pharmacists(name,qualification,registration,authority,status,hours)
SELECT 'Rohan Mehta','B.Pharm','DEMO-PH-002','Sample pharmacy council','Appointed','Mon–Sat · 2 PM–9 PM'
WHERE NOT EXISTS (SELECT 1 FROM pharmacists WHERE registration='DEMO-PH-002');
