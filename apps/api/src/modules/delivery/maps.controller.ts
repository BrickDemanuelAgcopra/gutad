import { Controller, Get, Inject, NotFoundException, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { z } from 'zod';
import { exactPoint, type MapConfig } from '@gutad/shared';
import { CurrentUser, JwtPayload, Public } from '../../common/auth';
import { zod } from '../../common/zod.pipe';
import { loadConfig } from '../../config/config';
import { DeliveryService } from './delivery.service';
import { CourierForecastService } from './courier-forecast.service';
import { RoutingService } from './routing.service';
import { DB, Db, DbOrTx } from '../../db/db.module';
import { deliveryJobs, deliveryZones } from '../../db/schema';

const From = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) });

/** Map settings for every client, and what the courier map draws. */
@ApiTags('12/13 Delivery & drivers')
@Controller()
export class MapsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly delivery: DeliveryService,
    private readonly forecast: CourierForecastService,
    private readonly routing: RoutingService,
  ) {}

  @Public() @Get('public/map-config') config(): MapConfig { return { styleUrl: loadConfig().MAP_STYLE_URL }; }

  /** The courier's zones (all active ones when they picked none), flagged busy when this hour needs more couriers. */
  @ApiBearerAuth() @Get('driver/map-zones') async zones(@CurrentUser() u: JwtPayload) {
    const d = await this.delivery.myDriver(u);
    const rows = await this.db.select({ id: deliveryZones.id, name: deliveryZones.name, polygon: deliveryZones.polygon }).from(deliveryZones)
      .where(and(eq(deliveryZones.isActive, true), eq(deliveryZones.kind, 'SERVICE'), isNotNull(deliveryZones.polygon), ...(d.zoneIds.length ? [inArray(deliveryZones.id, d.zoneIds)] : []))).limit(200);
    const end = Date.now() + 3_600_000;
    const busy = new Map((await this.forecast.busyTimes(d.zoneIds, 1)).filter((b) => b.hourStart.getTime() < end).map((b) => [b.zoneId, b]));
    return rows.map((r) => ({ id: r.id, name: r.name, coords: (r.polygon as { coordinates?: [number, number][][] } | null)?.coordinates?.[0] ?? [], busy: busy.has(r.id), boost: busy.get(r.id)?.campaignName ?? null }));
  }

  /** Road line from the courier to the next stop of their own active job; null when no routing provider can draw one. */
  @ApiBearerAuth() @Get('driver/jobs/:id/route') async route(@CurrentUser() u: JwtPayload, @Param('id', ParseUUIDPipe) id: string, @Query(zod(From)) from: z.infer<typeof From>) {
    const d = await this.delivery.myDriver(u);
    const [j] = await this.db.select().from(deliveryJobs).where(and(eq(deliveryJobs.id, id), eq(deliveryJobs.driverId, d.id), inArray(deliveryJobs.status, ['ASSIGNED', 'PICKED_UP']))).limit(1);
    if (!j) throw new NotFoundException();
    const to = exactPoint((j.status === 'PICKED_UP' ? j.dropoffAddress : j.pickupAddress) as { lat?: number; lng?: number });
    return { route: to ? await this.routing.shape(from, to) : null };
  }
}
