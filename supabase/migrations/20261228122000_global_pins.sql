alter table public.delivery_requests
 drop constraint delivery_requests_destination_lat_check,
 drop constraint delivery_requests_destination_lon_check,
 drop constraint delivery_requests_pickup_lat_check,
 drop constraint delivery_requests_pickup_lon_check,
 add constraint delivery_requests_destination_lat_check check (destination_lat between -90 and 90),
 add constraint delivery_requests_destination_lon_check check (destination_lon between -180 and 180),
 add constraint delivery_requests_pickup_lat_check check (pickup_lat between -90 and 90),
 add constraint delivery_requests_pickup_lon_check check (pickup_lon between -180 and 180);
