library(optparse)
library(ActivePathways)
library(tools)

# function for getting file extension separator
get_separator <- function(filename) {
  ext <- tolower(file_ext(filename))
  cat("File extension:", ext, "\n")
  if (ext == "csv") return(",") else return("\t")
}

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
              help=""),
  make_option(c("-f","--constraints_r_vector_str"), type="character", default=NULL,
              help="R-vector string for ActivePathways constraints (e.g., 'c(1, -1, 0, 0)').")
)

parser <- OptionParser(usage = "%prog -i data.csv etc.", option_list=option_list)

# get the parse information and assign to groups in the opt variable
opt = parse_args(parser)

# gmt file limitations
max_genes = 750
min_genes = 50

# check if files exist
if (!file.exists(opt$pvalue_file)) stop("pvalue_file not found!")
if (!is.null(opt$fc_file) && !file.exists(opt$fc_file)) stop("fc_file not found!")
if (!file.exists(opt$gmt_file)) stop("gmt_file not found!")



# get file separators
pval_separator <- get_separator(opt$pvalue_file)
fc_separator <-  if(!is.null(opt$fc_file)) get_separator(opt$fc_file) else NULL

# load p-value df
pval_df = read.csv(opt$pvalue_file, sep=pval_separator, row.names=1)
scores = as.matrix(pval_df)
rownames(scores) = rownames(pval_df)

# load fold change df
scores_dir <- NULL
if (!is.null(opt$fc_file)) {
  fc_df = read.csv(opt$fc_file, sep=fc_separator, row.names=1)
  scores_dir = as.matrix(fc_df)
  rownames(scores_dir) = rownames(fc_df)
  cat("Number of columns in scores_dir:", ncol(scores_dir), "separator", fc_separator, "\n")
}

# dynamic constraint vector handling
constraints_r_vector <- NULL

if (!is.null(scores_dir)) {
   if (!is.null(opt$constraints_r_vector_str)) { 
      # convert the string (e.g., 'c(1, -1, 0)') into a true R vector
      constraints_r_vector <- eval(parse(text = opt$constraints_r_vector_str))
   } 
  
  # dynamically zero out the FC file columns that the user wants to be directionless
  if (!is.null(constraints_r_vector)) {
      # find the columns where the constraint is set to 0
      zero_constraint_indices = which(constraints_r_vector == 0)
      
      # if any zero constraints exist, set those columns in scores_dir to zero
      if (length(zero_constraint_indices) > 0) {
          # set the corresponding columns in scores_dir to zero
          scores_dir[, zero_constraint_indices] = 0
      }
  }
}

# run ActivePathways; RNA, Methylation, CNAs, SNVs, SVs
if (!is.null(scores_dir)) {
  # Directional mode
  pos_enriched_pathways = ActivePathways(scores,
                                         scores_direction=scores_dir,
                                         constraints_vector=constraints_r_vector,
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

# print("ActivePathways Complete")
