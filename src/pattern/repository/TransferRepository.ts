import { type DateNumber, isTransferOpen } from "@gb-transit/gtfs-loader";
import type { StopIdx } from "../../gtfs/StopTable.js";
import type { TransferIndex } from "../../gtfs/GtfsLoader.js";
import type { Transfer } from "../../journey/Journey.js";

/**
 * Provides access to transfers
 */
export class TransferRepository {

  /** The transfers of each pair open on each date, once asked for */
  private readonly open = new Map<DateNumber, Map<Transfer[], Transfer[]>>();

  constructor(
    private readonly index: TransferIndex
  ) {}

  /**
   * Return the transfers between the given origin and destination which are open on the date, or
   * all of them where no date is given
   */
  public getTransfers(origin: StopIdx, destination: StopIdx, date?: DateNumber): Transfer[] {
    const transfers = this.index[origin]?.get(destination);

    if (transfers === undefined) {
      return [];
    }

    return date === undefined ? transfers : this.openOn(transfers, date);
  }

  private openOn(transfers: Transfer[], date: DateNumber): Transfer[] {
    let onDate = this.open.get(date);

    if (onDate === undefined) {
      onDate = new Map();
      this.open.set(date, onDate);
    }

    let open = onDate.get(transfers);

    if (open === undefined) {
      open = transfers.filter(transfer => isTransferOpen(transfer, date));
      onDate.set(transfers, open);
    }

    return open;
  }

}
