# Alec Bahcheli


library(optparse)
library(ActivePathways)

# options list for parser options
option_list <- list(
  make_option(c("-a","--pvalue_file"), type="character", default=NULL,
              help=""),
  make_option(c("-b","--fc_file"), type="character", default=NULL,
              help=""),
  make_option(c("-c","--gmt_file"), type="character", default=NULL,
              help=""),
  make_option(c("-d","--cytoscape_file_prefix"), type="character", default=NULL,
              help=""),
  make_option(c("-e","--enriched_pathways_file"), type="character", default=NULL,
              help="")
)

parser <- OptionParser(usage = "%prog -i data.csv etc.", option_list=option_list)

# get the parse information and assign to groups in the opt variable
opt = parse_args(parser)

#gmt file limitations
max_genes = 750
min_genes = 50

# load p-value df
pval_df = read.csv(opt$pvalue_file, sep='\t', row.names=1)
scores = as.matrix(pval_df)
rownames(scores) = rownames(pval_df)

# load fold change df
scores_dir <- NULL
if (!is.null(opt$fc_file)) {
  fc_df = read.csv(opt$fc_file, sep='\t', row.names=1)
  scores_dir = as.matrix(fc_df)
  rownames(scores_dir) = rownames(fc_df)
  scores_dir[,c(3,4)] = 0
}

# run ActivePathways; RNA, Methylation, CNAs, SNVs, SVs
if (!is.null(scores_dir)) {
  # Directional mode
  pos_enriched_pathways = ActivePathways(scores,
                                         scores_direction=scores_dir,
                                         constraints_vector=c(-1, 1, 0, 0),
                                         opt$gmt_file,
                                         cytoscape_file_tag=opt$cytoscape_file_prefix,
                                         geneset_filter=c(min_genes, max_genes),
                                         merge_method='DPM',
                                         significant=0.05)
} else {
  # Non-directional mode
  pos_enriched_pathways = ActivePathways(scores,
                                         opt$gmt_file,
                                         cytoscape_file_tag=opt$cytoscape_file_prefix,
                                         geneset_filter=c(min_genes, max_genes),
                                         merge_method='Brown',   # or Fisher
                                         significant=0.05)
}

# export enriched pathways
export_as_CSV(pos_enriched_pathways, opt$enriched_pathways_file)

print("ActivePathways Complete")
