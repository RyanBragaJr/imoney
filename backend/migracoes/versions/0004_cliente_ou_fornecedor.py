"""cliente ou fornecedor da transação

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-09 10:00:00

Texto livre e opcional com quem pagou ou recebeu (o cliente de uma receita, o fornecedor de uma
despesa). O que já existia fica sem.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0004'
down_revision: Union[str, Sequence[str], None] = '0003'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('transacoes', sa.Column('contraparte', sa.String(length=120), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('transacoes') as lote:
        lote.drop_column('contraparte')
