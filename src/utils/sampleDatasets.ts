// Raw CSV datasets provided purely as optional quick-test inputs.
// When loaded, they pass through the exact same parser, profiler, and live Gemini API pipeline
// as any user-uploaded CSV or Excel file. Never contains pre-canned recommendations.

export const SAMPLE_SAAS_CHURN_CSV = `account_id,signup_date,plan_tier,industry,monthly_recurring_revenue,seats_licensed,active_users_30d,support_tickets_90d,avg_ticket_resolution_hrs,nps_score,feature_adoption_pct,contract_months_remaining,churned
ACC-1001,2024-03-14,Enterprise,FinTech,4800,45,42,2,4.5,9,84.2,11,0
ACC-1002,2024-05-02,Growth,Retail,1200,14,6,8,19.2,4,31.5,2,1
ACC-1003,2024-01-19,Enterprise,Healthcare,6200,60,57,1,3.1,10,91.0,14,0
ACC-1004,2024-08-22,Starter,EdTech,350,5,2,6,24.8,3,22.0,1,1
ACC-1005,2024-02-11,Growth,Logistics,1450,18,16,3,7.2,8,72.4,8,0
ACC-1006,2024-06-30,Starter,Media,400,6,5,1,6.0,7,68.5,5,0
ACC-1007,2024-04-17,Growth,FinTech,1600,20,9,11,22.5,2,28.9,1,1
ACC-1008,2023-11-05,Enterprise,Manufacturing,5400,50,48,2,5.4,9,88.1,18,0
ACC-1009,2024-09-03,Starter,Retail,300,4,1,5,27.0,,19.5,1,1
ACC-1010,2024-03-28,Growth,Healthcare,1350,15,14,2,6.8,8,76.0,9,0
ACC-1011,2024-07-12,Enterprise,FinTech,7100,72,68,3,4.0,9,89.4,20,0
ACC-1012,2024-05-25,Growth,EdTech,1100,12,5,9,18.4,4,34.2,2,1
ACC-1013,2024-01-08,Starter,Logistics,380,5,4,2,8.5,7,63.0,6,0
ACC-1014,2024-06-14,Growth,Retail,1500,17,7,10,21.0,3,29.0,2,1
ACC-1015,2024-02-27,Enterprise,Manufacturing,5900,55,51,1,3.8,10,92.3,16,0
ACC-1016,2024-08-09,Starter,FinTech,420,6,2,7,25.1,2,21.4,1,1
ACC-1017,2024-04-04,Growth,Media,1280,15,13,3,9.2,7,70.1,7,0
ACC-1018,2024-07-29,Enterprise,Healthcare,6500,64,59,2,4.7,9,86.8,15,0
ACC-1019,2024-05-11,Starter,Retail,320,4,4,1,5.9,8,66.2,4,0
ACC-1020,2024-09-18,Growth,Logistics,1400,16,6,9,20.3,4,33.7,1,1
ACC-1021,2024-03-02,Enterprise,FinTech,5100,48,44,2,4.9,8,81.5,12,0
ACC-1022,2024-06-21,Growth,EdTech,1150,13,11,3,8.1,7,69.4,6,0
ACC-1023,2024-08-15,Starter,Media,360,5,2,6,23.6,3,24.8,1,1
ACC-1024,2024-02-19,Enterprise,Manufacturing,6800,68,65,1,3.4,10,94.1,22,0
ACC-1025,2024-04-26,Growth,Healthcare,1550,18,8,8,17.9,5,38.0,3,1
ACC-1026,2024-07-07,Starter,FinTech,450,7,6,2,7.5,8,71.2,5,0
ACC-1027,2024-05-19,Growth,Retail,1320,15,14,2,6.4,8,77.5,8,0
ACC-1028,2024-09-09,Starter,Logistics,310,4,1,7,28.4,2,17.9,1,1
ACC-1029,2024-01-24,Enterprise,Healthcare,5750,54,50,2,5.1,9,85.0,14,0
ACC-1030,2024-06-03,Growth,Media,1250,14,6,10,19.8,3,30.2,2,1
ACC-1031,2024-03-19,Enterprise,FinTech,4950,46,43,2,4.4,9,83.7,13,0
ACC-1032,2024-08-27,Starter,EdTech,340,5,4,1,6.7,7,64.1,6,0
ACC-1033,2024-04-11,Growth,Manufacturing,1480,17,15,3,7.9,8,74.8,9,0
ACC-1034,2024-07-23,Growth,Retail,1390,16,7,9,21.7,4,32.5,2,1
ACC-1035,2024-02-05,Enterprise,Logistics,6100,58,55,1,3.9,9,90.2,17,0`;

export const SAMPLE_RETAIL_DEMAND_CSV = `date,store_region,product_category,unit_price,discount_pct,marketing_spend_usd,foot_traffic,competitor_price_index,is_holiday_week,units_sold,gross_revenue_usd
2025-01-06,North,Electronics,249.00,5,1200,3420,1.02,0,142,33597.30
2025-01-13,North,Electronics,249.00,10,1550,3890,0.98,0,178,39889.80
2025-01-20,South,Apparel,68.00,15,900,4120,0.95,0,315,18207.00
2025-01-27,East,Home_Goods,125.00,0,750,2680,1.05,0,118,14750.00
2025-02-03,West,Electronics,249.00,12,1800,4050,0.97,0,196,42947.52
2025-02-10,North,Apparel,72.00,20,1400,4650,0.91,1,412,23731.20
2025-02-17,South,Home_Goods,130.00,5,820,2950,1.01,0,136,16796.00
2025-02-24,East,Electronics,239.00,8,1350,3510,1.00,0,164,36060.32
2025-03-03,West,Apparel,70.00,10,1100,3920,0.96,0,284,17892.00
2025-03-10,North,Home_Goods,128.00,15,1250,3310,0.94,0,189,20563.20
2025-03-17,South,Electronics,255.00,0,980,3120,1.06,0,121,30855.00
2025-03-24,East,Apparel,65.00,5,860,3640,0.99,0,260,16055.00
2025-03-31,West,Home_Goods,135.00,10,1180,3200,0.98,0,165,20047.50
2025-04-07,North,Electronics,249.00,15,2100,4480,0.93,0,224,47409.60
2025-04-14,South,Apparel,69.00,25,1650,5100,0.89,1,488,25254.00
2025-04-21,East,Home_Goods,122.00,5,790,2740,1.03,0,129,14951.10
2025-04-28,West,Electronics,245.00,10,1490,3780,0.99,0,185,40792.50
2025-05-05,North,Apparel,74.00,12,1220,4180,0.95,0,332,21619.84
2025-05-12,South,Home_Goods,129.00,8,960,3080,1.00,0,152,18039.36
2025-05-19,East,Electronics,252.00,5,1310,3590,1.01,0,158,37825.20
2025-05-26,West,Apparel,68.00,20,1750,5340,0.90,1,510,27744.00
2025-06-02,North,Home_Goods,132.00,10,1150,3190,0.97,0,161,19126.80
2025-06-09,South,Electronics,244.00,12,1680,4120,0.96,0,204,43802.88
2025-06-16,East,Apparel,71.00,5,890,3700,1.00,0,275,18548.75
2025-06-23,West,Home_Goods,126.00,15,1320,3480,0.94,0,198,21205.80
2025-06-30,North,Electronics,249.00,20,2400,4920,0.91,1,268,53385.60
2025-07-07,South,Apparel,67.00,10,1050,3880,0.97,0,296,17848.80
2025-07-14,East,Home_Goods,124.00,0,720,2610,1.04,0,114,14136.00`;
