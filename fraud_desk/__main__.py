import argparse,os
from pathlib import Path
os.environ.update(OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='2',MKL_NUM_THREADS='1')
from .pilot import run
from .data import process
from .study import study
from fcntl import flock,LOCK_EX,LOCK_NB

def main():
    p=argparse.ArgumentParser()
    p.add_argument('mode',choices=['sample','full'])
    p.add_argument('--root',type=Path)
    args=p.parse_args()
    root=args.root or Path('data')/args.mode
    root.parent.mkdir(exist_ok=True,parents=True)
    with (root.parent/(root.name+'.lock')).open('a') as f:
        flock(f,LOCK_EX|LOCK_NB)
        if not (root/'generation.json').exists():run(root,680 if args.mode=='sample' else 12400,args.mode)
        if not (root/'quality.json').exists():process(root)
        study(root,args.mode=='full')
if __name__=='__main__':main()
