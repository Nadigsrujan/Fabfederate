"""Local command-line entry points for auditable file-driven research."""

import argparse
import json
from pathlib import Path

from fabfederate.config import load_config
from fabfederate.utils.io import write_json


def parser():
    root = argparse.ArgumentParser(prog="fabfederate", description="Offline CNC wear research")
    commands = root.add_subparsers(dest="command", required=True)
    download = commands.add_parser("download", help="Retrieve and hash the NASA-linked archive")
    download.add_argument("--data-root", default="data/raw")
    download.add_argument("--dataset", choices=["nasa", "uniwear"], default="nasa")
    download.add_argument("--force", action="store_true")
    for command in ("audit", "prepare", "study"):
        entry = commands.add_parser(command)
        entry.add_argument("--config", type=Path)
        entry.add_argument("--source", type=Path)
        entry.add_argument("--output", type=Path)
        if command == "study":
            entry.add_argument("--no-explain", action="store_true", help="Omit SHAP (recorded in manifest)")
            entry.add_argument("--seeds", type=int, nargs="+")
            entry.add_argument("--scenarios", nargs="+", choices=["iid", "condition", "quantity", "label", "few_shot"])
    report = commands.add_parser("report")
    report.add_argument("experiment", type=Path)
    for command in ("predict", "explain"):
        entry = commands.add_parser(command)
        entry.add_argument("--model", type=Path, required=True)
        entry.add_argument("--input", type=Path, required=True)
        entry.add_argument("--output", type=Path, required=True)
        if command == "explain":
            entry.add_argument("--background", type=Path, required=True,
                               help="Prepared Parquet table with explicit train split")
    portal = commands.add_parser("portal", help="Studio/client portal demo data and training")
    portal.add_argument("action", choices=["init", "reset", "round", "tick"])
    serve = commands.add_parser("serve", help="Serve the API and built web app (LAN/phones: --host 0.0.0.0)")
    serve.add_argument("--host", default="127.0.0.1")
    serve.add_argument("--port", type=int, default=8000)
    campus = commands.add_parser("campus-validate", help="Validate approved read-only recordings")
    campus.add_argument("--manifest", type=Path, required=True)
    campus.add_argument("--model", type=Path, required=True)
    campus.add_argument("--output", type=Path, required=True)
    return root


def main(argv=None):
    args = parser().parse_args(argv)
    try:
        if args.command == "portal":
            from fabfederate.portal.store import Store
            from fabfederate.portal import service
            store = Store()
            if args.action in ("init", "reset"):
                result = service.seed_demo(store, reset=args.action == "reset")
            elif args.action == "round":
                result = service.start_round(store, trigger="cli")
            else:
                result = service.scheduler_tick(store)
            print(json.dumps(result, indent=2, default=str))
            return 0
        if args.command == "serve":
            import uvicorn
            from fabfederate.portal.router import lan_addresses
            print(f"FabFederate on http://127.0.0.1:{args.port}")
            if args.host == "0.0.0.0":
                for address in lan_addresses():
                    print(f"  same Wi-Fi / phones:  http://{address}:{args.port}")
            uvicorn.run("fabfederate.api.app:app", host=args.host, port=args.port)
            return 0
        if args.command == "download":
            from fabfederate.data.acquisition import acquire_nasa
            if args.dataset == 'uniwear':
                from fabfederate.data.uniwear import acquire_uniwear
                result = acquire_uniwear(Path(args.data_root) / 'uniwear')
            else:
                result = acquire_nasa(args.data_root, args.force)
            print(json.dumps(result, indent=2))
        elif args.command in {"audit", "prepare", "study"}:
            config = load_config(args.config)
            if args.source:
                config["data_path"] = str(args.source)
            if args.output:
                config["output_dir"] = str(args.output)
            if args.command == "study":
                from fabfederate.pipelines.study import run_study
                if args.seeds:
                    config["seeds"] = args.seeds
                if args.scenarios:
                    config["scenarios"] = args.scenarios
                print(run_study(config, explain=not args.no_explain).resolve())
            else:
                from fabfederate.data.dataset import load_source
                output = Path(config["output_dir"])
                if config['dataset'] == 'uniwear_nuaa':
                    from fabfederate.data.uniwear import prepare_uniwear
                    prepared = prepare_uniwear(config, output)
                    if args.command == 'audit':
                        print((output / 'audit.json').read_text())
                    else:
                        print(f'{len(prepared.frame)} rows; {len(prepared.feature_names)} features; {output.resolve()}')
                    return
                runs = load_source(config)
                if args.command == "audit":
                    from fabfederate.data.audit import audit_runs
                    result = audit_runs(runs)
                    write_json(output / "audit.json", result)
                    print(json.dumps(result, indent=2))
                else:
                    from fabfederate.data.preprocessing import prepare_dataset
                    prepared = prepare_dataset(runs, output, config)
                    print(f"{len(prepared.frame)} windows; {len(prepared.feature_names)} features; {output.resolve()}")
        elif args.command == "report":
            from fabfederate.evaluation.report import generate_report
            print(generate_report(args.experiment).resolve())
        elif args.command in {"predict", "explain"}:
            from fabfederate.inference.pipeline import explain_file, predict_file
            if args.command == "predict":
                predict_file(args.model, args.input, args.output)
            else:
                explain_file(args.model, args.input, args.background, args.output)
            print(args.output.resolve())
        elif args.command == "campus-validate":
            from fabfederate.campus_cnc.validation import validate_recordings
            print(validate_recordings(args.manifest, args.model, args.output).resolve())
    except (ValueError, FileNotFoundError, FileExistsError) as error:
        parser().exit(2, f"fabfederate: {error}\n")


if __name__ == "__main__":
    main()
