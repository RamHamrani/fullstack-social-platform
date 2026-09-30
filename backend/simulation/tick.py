"""Run a single simulation tick from the command line: `python -m simulation.tick`."""

from simulation.engine import tick


def main():
    actions = tick()
    for line in actions:
        print(line)
    print(f"{len(actions)} agent action(s).")


if __name__ == "__main__":
    main()
