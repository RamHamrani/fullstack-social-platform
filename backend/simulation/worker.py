"""Keeps the agents active: runs a simulation tick every few minutes (`python -m simulation.worker`).

This is the `worker` service in docker-compose. Settings:
    SIM_ENABLED               "false" pauses the agents without stopping the worker
    SIM_INTERVAL_SECONDS      average seconds between ticks (default 300)
    SIM_MAX_ACTIONS_PER_TICK  most agents that act in one tick (default 3)
"""

import logging
import os
import random
import time

from simulation.engine import tick

logger = logging.getLogger("simulation")


def interval_seconds(rng):
    """The configured interval with up to ±20% jitter, so agents do not act on a fixed beat."""
    base = int(os.getenv("SIM_INTERVAL_SECONDS", "300"))
    jitter = base // 5
    return max(1, base + rng.randint(-jitter, jitter))


def run(max_iterations=None, sleep=time.sleep, rng=None):
    """Tick forever (or `max_iterations` times). A failed tick is logged and the loop carries on."""
    rng = rng or random.Random()
    iteration = 0
    while max_iterations is None or iteration < max_iterations:
        iteration += 1
        if os.getenv("SIM_ENABLED", "true").lower() == "true":
            try:
                for line in tick(rng=rng):
                    logger.info(line)
            except Exception:  # keep the agents alive through a DB restart or a bad row
                logger.exception("Simulation tick failed")
        sleep(interval_seconds(rng))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
    run()
