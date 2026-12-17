-- Chef texts are now opt-in under their own 'chef' topic: carry over the "Text me alerts" choice already made on chef applications.
UPDATE "users" u
SET "notification_prefs" = jsonb_set(coalesce(u."notification_prefs", '{}'::jsonb), '{chef}', coalesce(u."notification_prefs"->'chef', '{}'::jsonb) || '{"sms": true}'::jsonb)
FROM "chef_applications" a
WHERE a."user_id" = u."id" AND (a."data"->'account'->>'smsConsent') = 'true';
